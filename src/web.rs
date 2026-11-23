//! HTTP surface: the light setup page, OAuth, MCP-link management, the
//! health API Lumen exposed, and the MCP endpoint.

use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::{Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use chrono::{DateTime, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::PgPool;

use crate::google::client::{filter_for, ErrorKind, GoogleHealthClient, HealthError};
use crate::google::dto::TimeFilter;
use crate::health::models::HealthSnapshot;
use crate::health::time::{add_days, clamp, start_of_day};
use crate::cache::SnapCache;
use crate::mcp;
use crate::store::{self, Session};
use crate::{assets, config, crypto, google, health, oauth};

const SESSION_COOKIE: &str = "aorta_session";
const PKCE_COOKIE: &str = "aorta_pkce";
const STATE_COOKIE: &str = "aorta_state";
/// Browsers cap cookie lifetime at 400 days; the server-side expiry governs.
const COOKIE_MAX_AGE_DAYS: i64 = 400;

#[derive(Clone)]
pub struct AppState(Arc<Inner>);
pub struct Inner {
    pub db: PgPool,
    pub snap_cache: SnapCache,
}
impl std::ops::Deref for AppState {
    type Target = Inner;
    fn deref(&self) -> &Inner {
        &self.0
    }
}

pub fn router(db: PgPool) -> Router {
    let state = AppState(Arc::new(Inner { db, snap_cache: SnapCache::default() }));
    Router::new()
        .route("/", get(assets::index))
        .route("/login", get(assets::index))
        .route("/mcp", get(assets::index))
        .route("/healthz", get(|| async { "ok" }))
        .route("/api/auth/google", get(auth_google))
        .route("/api/auth/callback", get(auth_callback))
        .route("/api/auth/session", get(auth_session))
        .route("/api/auth/signout", post(auth_signout))
        .route("/api/auth/demo", post(auth_demo))
        .route("/api/auth/mcp-token", get(tokens_list).post(tokens_mint).delete(tokens_revoke))
        .route("/api/profile", get(profile_get).patch(profile_patch))
        .route("/api/health/snapshot", get(health_snapshot))
        .route("/api/health/workout-heart-rate", get(workout_heart_rate))
        .route("/api/health/diagnostics", post(diagnostics))
        .route("/api/mcp", post(mcp_post).get(mcp_get).delete(|| async { StatusCode::OK }))
        .merge(assets::routes())
        .layer(tower_http::compression::CompressionLayer::new())
        .with_state(state)
}

// MARK: - Helpers

pub type ApiError = (StatusCode, String);

fn err(status: StatusCode, message: impl Into<String>) -> Response {
    (status, no_store(), Json(json!({ "error": message.into() }))).into_response()
}

fn no_store() -> [(header::HeaderName, HeaderValue); 1] {
    [(header::CACHE_CONTROL, HeaderValue::from_static("no-store"))]
}

fn ok_json(v: impl serde::Serialize) -> Response {
    (no_store(), Json(v)).into_response()
}

fn internal(e: anyhow::Error) -> Response {
    tracing::error!("{e:#}");
    err(StatusCode::INTERNAL_SERVER_ERROR, "Something went wrong on Aorta's side.")
}

fn cookie(name: &'static str, value: String, max_age: time_crate::Duration) -> Cookie<'static> {
    let mut c = Cookie::new(name, value);
    c.set_http_only(true);
    c.set_same_site(SameSite::Lax);
    c.set_secure(config::get().secure_cookies());
    c.set_path("/");
    c.set_max_age(max_age);
    c
}

fn removal(name: &'static str) -> Cookie<'static> {
    let mut c = Cookie::from(name);
    c.set_path("/");
    c
}

mod time_crate {
    pub use time::Duration;
}

async fn cookie_session(state: &AppState, jar: &CookieJar) -> Result<Option<Session>, Response> {
    let Some(token) = jar.get(SESSION_COOKIE).map(|c| c.value().to_string()) else { return Ok(None) };
    store::session_for_cookie(&state.db, &token).await.map_err(internal)
}

fn bearer(headers: &HeaderMap) -> Option<String> {
    let h = headers.get(header::AUTHORIZATION)?.to_str().ok()?;
    (h.len() > 7 && h[..7].eq_ignore_ascii_case("bearer ")).then(|| h[7..].trim().to_string())
}

/// Cookie for the browser, bearer MCP token for machines.
async fn request_session(state: &AppState, jar: &CookieJar, headers: &HeaderMap) -> Result<Option<Session>, Response> {
    if let Some(s) = cookie_session(state, jar).await? {
        return Ok(Some(s));
    }
    match bearer(headers) {
        Some(t) => store::session_for_mcp_token(&state.db, &t).await.map_err(internal),
        None => Ok(None),
    }
}

fn user_agent(headers: &HeaderMap) -> Option<String> {
    headers.get(header::USER_AGENT).and_then(|v| v.to_str().ok()).map(|s| s.chars().take(300).collect())
}

fn login_error(message: &str) -> Response {
    let mut url = url::Url::parse(&format!("{}/login", config::get().app_url)).unwrap();
    url.query_pairs_mut().append_pair("error", message);
    Redirect::to(url.as_str()).into_response()
}

const EXPIRED: &str = "Your Google session expired. Please sign in again.";

/// One sync — demo data, or Google through the stored grant. Writes the cache.
pub async fn snapshot_for(state: &AppState, session: &Session, days: i64) -> Result<HealthSnapshot, ApiError> {
    if session.demo {
        return Ok(health::sample::generate(days, Utc::now()));
    }
    let token = store::valid_access_token(&state.db, session.user_id).await.ok().flatten();
    let Some(token) = token else {
        // The grant is unrecoverable, and so is everything minted against it.
        let _ = store::forget_google_account(&state.db, session.user_id).await;
        state.snap_cache.forget(session.user_id);
        return Err((StatusCode::UNAUTHORIZED, EXPIRED.into()));
    };
    match google::sync::synchronize(&token, days).await {
        Ok(snapshot) => {
            let _ = store::write_cached_snapshot(&state.db, session.user_id, days, &snapshot).await;
            Ok(snapshot)
        }
        Err(HealthError { kind: ErrorKind::Unauthorized, message, .. }) => {
            let _ = store::forget_google_account(&state.db, session.user_id).await;
            state.snap_cache.forget(session.user_id);
            Err((StatusCode::UNAUTHORIZED, message))
        }
        Err(e) => Err((StatusCode::BAD_GATEWAY, e.message)),
    }
}

// MARK: - Auth

async fn auth_google(jar: CookieJar) -> Response {
    if let Some(e) = oauth::configuration_error() {
        return login_error(e);
    }
    let (verifier, challenge) = crypto::pkce_pair();
    let state = crypto::random_state();
    let jar = jar
        .add(cookie(PKCE_COOKIE, verifier, time_crate::Duration::seconds(600)))
        .add(cookie(STATE_COOKIE, state.clone(), time_crate::Duration::seconds(600)));
    (jar, Redirect::to(&oauth::authorization_url(&challenge, &state))).into_response()
}

#[derive(Deserialize)]
struct CallbackQuery {
    code: Option<String>,
    state: Option<String>,
    error: Option<String>,
}

async fn auth_callback(State(st): State<AppState>, jar: CookieJar, headers: HeaderMap, Query(q): Query<CallbackQuery>) -> Response {
    let verifier = jar.get(PKCE_COOKIE).map(|c| c.value().to_string());
    let expected = jar.get(STATE_COOKIE).map(|c| c.value().to_string());
    let jar = jar.remove(removal(PKCE_COOKIE)).remove(removal(STATE_COOKIE));

    if let Some(e) = q.error {
        let msg = if e == "access_denied" { "You declined access, so there is nothing to connect.".to_string() } else { e };
        return (jar, login_error(&msg)).into_response();
    }
    let Some(code) = q.code else { return (jar, login_error("Google did not return an authorization code.")).into_response() };
    let state_ok = matches!((&expected, &q.state), (Some(e), Some(s)) if crypto::constant_eq(e, s));
    let (Some(verifier), true) = (verifier, state_ok) else {
        return (jar, login_error("The sign-in attempt expired. Please try again.")).into_response();
    };

    let result: anyhow::Result<String> = async {
        let tokens = oauth::exchange_code(&code, &verifier).await?;
        let profile = oauth::fetch_profile(&tokens.access_token)
            .await
            .ok_or_else(|| anyhow::anyhow!("Google did not return your profile. Please try again."))?;
        store::sign_in(&st.db, &profile, &tokens, user_agent(&headers).as_deref()).await
    }
    .await;

    match result {
        Ok(token) => {
            let jar = jar.add(cookie(SESSION_COOKIE, token, time_crate::Duration::days(COOKIE_MAX_AGE_DAYS)));
            (jar, Redirect::to(&format!("{}/", config::get().app_url))).into_response()
        }
        Err(e) => (jar, login_error(&e.to_string())).into_response(),
    }
}

async fn auth_session(State(st): State<AppState>, jar: CookieJar) -> Response {
    let session = match cookie_session(&st, &jar).await {
        Ok(s) => s,
        Err(r) => return r,
    };
    let c = config::get();
    ok_json(json!({
        "signedIn": session.is_some(),
        "demo": session.as_ref().map(|s| s.demo).unwrap_or(false),
        "profile": session.as_ref().map(|s| json!({
            "name": s.profile.name(),
            "givenName": s.profile.given_name,
            "email": s.profile.email,
            "pictureURL": s.profile.picture,
        })),
        "configured": c.oauth_configured(),
        "demoAvailable": c.demo,
        "scopes": session.as_ref().and_then(|s| s.tokens.as_ref()).map(|t| t.scopes.clone()).unwrap_or_default(),
        "appUrl": c.app_url,
    }))
}

async fn auth_signout(State(st): State<AppState>, jar: CookieJar) -> Response {
    if let Ok(Some(s)) = cookie_session(&st, &jar).await {
        if !s.demo {
            if let Some(t) = &s.tokens {
                oauth::revoke(t.refresh_token.as_deref().unwrap_or(&t.access_token)).await;
            }
            if let Err(e) = store::forget_google_account(&st.db, s.user_id).await {
                return internal(e);
            }
            st.snap_cache.forget(s.user_id);
        }
    }
    if let Some(t) = jar.get(SESSION_COOKIE) {
        store::clear_session(&st.db, t.value()).await;
    }
    (jar.remove(removal(SESSION_COOKIE)), ok_json(json!({ "ok": true }))).into_response()
}

async fn auth_demo(State(st): State<AppState>, jar: CookieJar, headers: HeaderMap) -> Response {
    if !config::get().demo {
        return err(StatusCode::NOT_FOUND, "Demo mode is disabled on this instance.");
    }
    match store::sign_in_demo(&st.db, user_agent(&headers).as_deref()).await {
        Ok(token) => (jar.add(cookie(SESSION_COOKIE, token, time_crate::Duration::days(COOKIE_MAX_AGE_DAYS))), ok_json(json!({ "ok": true })))
            .into_response(),
        Err(e) => internal(e),
    }
}

// MARK: - MCP links

macro_rules! signed_in {
    ($st:expr, $jar:expr) => {
        match cookie_session(&$st, &$jar).await {
            Ok(Some(s)) => s,
            Ok(None) => return err(StatusCode::UNAUTHORIZED, "Not signed in."),
            Err(r) => return r,
        }
    };
}

async fn tokens_list(State(st): State<AppState>, jar: CookieJar) -> Response {
    let s = signed_in!(st, jar);
    match store::list_mcp_tokens(&st.db, s.user_id).await {
        Ok(tokens) => ok_json(json!({ "tokens": tokens, "demo": s.demo })),
        Err(e) => internal(e),
    }
}

async fn tokens_mint(State(st): State<AppState>, jar: CookieJar, body: Bytes) -> Response {
    let s = signed_in!(st, jar);
    let label = serde_json::from_slice::<Value>(&body)
        .ok()
        .and_then(|v| v.get("label").and_then(|l| l.as_str()).map(|l| l.trim().chars().take(60).collect::<String>()))
        .filter(|l| !l.is_empty());
    match store::mint_mcp_token(&st.db, s.user_id, label.as_deref()).await {
        Ok((token, summary)) => {
            let url = format!("{}/api/mcp?token={token}", config::get().app_url);
            ok_json(json!({ "token": token, "url": url, "summary": summary, "demo": s.demo }))
        }
        Err(e) => internal(e),
    }
}

#[derive(Deserialize)]
struct IdQuery {
    id: Option<String>,
}

async fn tokens_revoke(State(st): State<AppState>, jar: CookieJar, Query(q): Query<IdQuery>) -> Response {
    let s = signed_in!(st, jar);
    let Some(id) = q.id.and_then(|i| uuid::Uuid::parse_str(&i).ok()) else { return err(StatusCode::BAD_REQUEST, "Missing token id.") };
    match store::revoke_mcp_token(&st.db, s.user_id, id).await {
        Ok(true) => ok_json(json!({ "ok": true })),
        Ok(false) => err(StatusCode::NOT_FOUND, "No such token."),
        Err(e) => internal(e),
    }
}

// MARK: - Profile

async fn profile_get(State(st): State<AppState>, jar: CookieJar) -> Response {
    let s = signed_in!(st, jar);
    if s.demo {
        return ok_json(json!({ "birthDate": null, "sex": null, "demo": true }));
    }
    match (store::birth_date(&st.db, s.user_id).await, store::sex(&st.db, s.user_id).await) {
        (Ok(d), Ok(sex)) => ok_json(json!({ "birthDate": d, "sex": sex, "demo": false })),
        (Err(e), _) | (_, Err(e)) => internal(e),
    }
}

async fn profile_patch(State(st): State<AppState>, jar: CookieJar, body: Bytes) -> Response {
    let s = signed_in!(st, jar);
    let body = serde_json::from_slice::<Value>(&body).unwrap_or(Value::Null);
    // Each field is optional: only what is sent is changed.
    let birth = match body.get("birthDate") {
        None => None,
        Some(Value::Null) => Some(None),
        Some(Value::String(d)) => match NaiveDate::parse_from_str(d, "%Y-%m-%d")
            .ok()
            .filter(|p| p.format("%Y-%m-%d").to_string() == *d && *p <= Utc::now().date_naive())
        {
            Some(p) => Some(Some(p)),
            None => return err(StatusCode::BAD_REQUEST, "birthDate must be YYYY-MM-DD in the past, or null."),
        },
        _ => return err(StatusCode::BAD_REQUEST, "birthDate must be YYYY-MM-DD in the past, or null."),
    };
    let sex = match body.get("sex") {
        None => None,
        Some(Value::Null) => Some(None),
        Some(Value::String(v)) if v == "male" || v == "female" => Some(Some(v.clone())),
        _ => return err(StatusCode::BAD_REQUEST, "sex must be \"male\", \"female\" or null."),
    };
    if !s.demo {
        if let Some(b) = birth {
            if let Err(e) = store::set_birth_date(&st.db, s.user_id, b).await {
                return internal(e);
            }
        }
        if let Some(x) = &sex {
            if let Err(e) = store::set_sex(&st.db, s.user_id, x.as_deref()).await {
                return internal(e);
            }
        }
    }
    let (b, x) = if s.demo {
        (None, None)
    } else {
        (store::birth_date(&st.db, s.user_id).await.ok().flatten(), store::sex(&st.db, s.user_id).await.ok().flatten())
    };
    ok_json(json!({ "birthDate": b, "sex": x, "demo": s.demo }))
}

// MARK: - Health API

#[derive(Deserialize)]
struct SnapshotQuery {
    days: Option<String>,
    source: Option<String>,
}

async fn health_snapshot(State(st): State<AppState>, jar: CookieJar, headers: HeaderMap, Query(q): Query<SnapshotQuery>) -> Response {
    let session = match request_session(&st, &jar, &headers).await {
        Ok(Some(s)) => s,
        Ok(None) => return err(StatusCode::UNAUTHORIZED, "Not signed in."),
        Err(r) => return r,
    };
    let days = clamp(q.days.and_then(|d| d.parse::<f64>().ok()).filter(|d| *d != 0.0 && d.is_finite()).unwrap_or(30.0), 7.0, 90.0) as i64;

    // `source=cache`: the last stored fold, in one read. 204 when absent or narrower.
    if q.source.as_deref() == Some("cache") && !session.demo {
        return match store::read_cached_snapshot(&st.db, session.user_id).await {
            Ok(Some((stored, payload))) if stored as i64 >= days => ok_json(payload),
            _ => StatusCode::NO_CONTENT.into_response(),
        };
    }
    match snapshot_for(&st, &session, days).await {
        Ok(s) => ok_json(s),
        Err((status, message)) => err(status, message),
    }
}

#[derive(Deserialize)]
struct IntervalQuery {
    start: Option<String>,
    end: Option<String>,
}

async fn workout_heart_rate(State(st): State<AppState>, jar: CookieJar, headers: HeaderMap, Query(q): Query<IntervalQuery>) -> Response {
    let session = match request_session(&st, &jar, &headers).await {
        Ok(Some(s)) => s,
        Ok(None) => return err(StatusCode::UNAUTHORIZED, "Not signed in."),
        Err(r) => return r,
    };
    if session.demo {
        return ok_json(json!({ "samples": [] }));
    }
    let parse = |v: Option<String>| v.and_then(|s| DateTime::parse_from_rfc3339(&s).ok()).map(|d| d.with_timezone(&Utc));
    let (Some(start), Some(end)) = (parse(q.start), parse(q.end)) else { return err(StatusCode::BAD_REQUEST, "Invalid interval.") };
    if end <= start {
        return err(StatusCode::BAD_REQUEST, "Invalid interval.");
    }
    if end - start > chrono::Duration::hours(12) {
        return err(StatusCode::BAD_REQUEST, "Interval too long.");
    }
    let Some(token) = store::valid_access_token(&st.db, session.user_id).await.ok().flatten() else {
        return err(StatusCode::UNAUTHORIZED, EXPIRED);
    };
    match google::sync::workout_heart_rate(&token, start, end).await {
        Ok(samples) => ok_json(json!({ "samples": samples })),
        Err(e) => err(StatusCode::BAD_GATEWAY, e.message),
    }
}

async fn diagnostics(State(st): State<AppState>, jar: CookieJar) -> Response {
    let s = signed_in!(st, jar);
    if s.demo {
        return err(StatusCode::BAD_REQUEST, "Diagnostics probe the live API; the demo session has no token.");
    }
    let Some(token) = store::valid_access_token(&st.db, s.user_id).await.ok().flatten() else {
        return err(StatusCode::UNAUTHORIZED, EXPIRED);
    };
    let client = GoogleHealthClient::new(token);
    let mut results = vec![client.probe("pairedDevices", "pairedDevices", &[], 600).await];
    let end = add_days(start_of_day(Utc::now()), 1);
    let start = add_days(end, -30);
    let probed = [
        ("steps", TimeFilter::Interval),
        ("distance", TimeFilter::Interval),
        ("active-zone-minutes", TimeFilter::Interval),
        ("active-energy-burned", TimeFilter::Interval),
        ("total-calories", TimeFilter::CivilInterval),
        ("heart-rate", TimeFilter::Sample),
        ("daily-resting-heart-rate", TimeFilter::Unsupported),
        ("sleep", TimeFilter::SessionEnd),
        ("oxygen-saturation", TimeFilter::Sample),
        ("exercise", TimeFilter::SessionEnd),
    ];
    for (path, kind) in probed {
        let p = format!("dataTypes/{path}/dataPoints");
        results.push(client.probe(&format!("{path} — no filter"), &p, &[("pageSize", "3".into())], 600).await);
        if let Some(f) = filter_for(path, kind, start, end) {
            results.push(client.probe(&format!("{path} — 30-day filter"), &p, &[("pageSize", "3".into()), ("filter", f)], 600).await);
        }
    }
    results.push(client.probe("exercise — one complete data point", "dataTypes/exercise/dataPoints", &[("pageSize", "1".into())], 12_000).await);
    // Aorta Age inputs: one full point each, to confirm field names.
    for t in ["daily-vo2-max", "vo2-max", "run-vo2-max", "weight", "body-fat"] {
        results.push(client.probe(&format!("{t} — one complete data point"), &format!("dataTypes/{t}/dataPoints"), &[("pageSize", "2".into())], 3_000).await);
    }
    for candidate in ["location", "location-sample", "exercise-route", "gps"] {
        results.push(
            client
                .probe(&format!("{candidate} — does this type exist?"), &format!("dataTypes/{candidate}/dataPoints"), &[("pageSize", "1".into())], 4_000)
                .await,
        );
    }
    ok_json(json!({ "results": results }))
}

// MARK: - MCP

#[derive(Deserialize)]
struct TokenQuery {
    token: Option<String>,
}

async fn mcp_post(State(st): State<AppState>, headers: HeaderMap, Query(q): Query<TokenQuery>, body: Bytes) -> Response {
    let mut session = None;
    for candidate in [q.token, bearer(&headers)].into_iter().flatten() {
        match store::session_for_mcp_token(&st.db, &candidate).await {
            Ok(Some(s)) => {
                session = Some(s);
                break;
            }
            Ok(None) => {}
            Err(e) => return internal(e),
        }
    }
    let Some(session) = session else {
        return (StatusCode::UNAUTHORIZED, Json(json!({ "error": "Invalid or missing token." }))).into_response();
    };
    let Ok(body) = serde_json::from_slice::<Value>(&body) else {
        return (StatusCode::BAD_REQUEST, Json(json!({ "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": "Parse error" } })))
            .into_response();
    };
    let batch = body.is_array();
    let messages: Vec<Value> = match body {
        Value::Array(a) => a,
        other => vec![other],
    };
    let mut replies = vec![];
    for m in &messages {
        if let Some(r) = mcp::handle(&st, &session, m).await {
            replies.push(r);
        }
    }
    if replies.is_empty() {
        return StatusCode::ACCEPTED.into_response();
    }
    let out = if batch { Value::Array(replies) } else { replies.into_iter().next().unwrap() };
    ok_json(out)
}

/// No server-initiated stream to offer; the spec allows declining the GET.
async fn mcp_get() -> Response {
    (StatusCode::METHOD_NOT_ALLOWED, [(header::ALLOW, "POST")]).into_response()
}
