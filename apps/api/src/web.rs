use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use axum::body::{Body, Bytes};
use axum::extract::{Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use chrono::{NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_header::SetResponseHeader;
use tower_http::set_header::SetResponseHeaderLayer;
use uuid::Uuid;

use crate::dashboard::{self, Profile};
use crate::health::time::{add_days, local_date, start_of_day};
use crate::store::{self, Session};
use crate::{config, crypto, data, mcp, oauth, settings, syncer};

const SESSION_COOKIE: &str = "pulse_session";
const PKCE_COOKIE: &str = "pulse_pkce";
const STATE_COOKIE: &str = "pulse_state";
const CONSENT_COOKIE: &str = "aorta_consent";
const COOKIE_MAX_AGE_DAYS: i64 = 400;

#[derive(Clone)]
pub struct AppState(Arc<Inner>);

pub struct Inner {
    pub db: PgPool,
    rendered: Mutex<HashMap<(Uuid, i64, Option<NaiveDate>), (String, Bytes)>>,
}

impl std::ops::Deref for AppState {
    type Target = Inner;
    fn deref(&self) -> &Inner {
        &self.0
    }
}

impl AppState {
    pub fn new(db: PgPool) -> Self {
        Self(Arc::new(Inner { db, rendered: Mutex::new(HashMap::new()) }))
    }

    pub fn invalidate(&self, user: Uuid) {
        self.rendered.lock().unwrap().retain(|(u, _, _), _| *u != user);
    }

    fn invalidator(&self) -> impl Fn(Uuid) + Clone + Send + Sync + 'static {
        let state = self.clone();
        move |user| state.invalidate(user)
    }
}

pub fn router(state: AppState, static_dir: &str, landing_dir: &str) -> Router {
    syncer::spawn_scheduler(state.db.clone(), state.invalidator());

    let index = format!("{static_dir}/index.html");
    let spa = ServeDir::new(static_dir).precompressed_br().precompressed_gzip().fallback(ServeFile::new(index.clone()));
    let immutable = |svc| SetResponseHeader::overriding(svc, header::CACHE_CONTROL, HeaderValue::from_static("public, max-age=31536000, immutable"));
    let app_assets = ServeDir::new(format!("{static_dir}/assets")).precompressed_br().precompressed_gzip();
    let landing_assets = ServeDir::new(format!("{landing_dir}/_astro")).precompressed_br().precompressed_gzip();
    let landing = ServeDir::new(landing_dir)
        .precompressed_br()
        .precompressed_gzip()
        .not_found_service(ServeFile::new(format!("{landing_dir}/index.html")));
    let no_cache = HeaderValue::from_static("no-cache");
    let landing = SetResponseHeader::overriding(
        SetResponseHeader::if_not_present(landing, header::CACHE_CONTROL, no_cache.clone()),
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static("default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"),
    );

    let api = Router::new()
        .route("/api/auth/google", get(auth_google))
        .route("/api/auth/callback", get(auth_callback))
        .route("/api/auth/session", get(auth_session))
        .route("/api/auth/signout", post(auth_signout))
        .route("/api/auth/demo", post(auth_demo))
        .route("/api/profile", get(profile_get).patch(profile_patch))
        .route("/api/settings", get(settings_get).patch(settings_patch))
        .route("/api/account", axum::routing::delete(account_delete))
        .route("/api/auth/mcp-token", get(tokens_list).post(tokens_mint).delete(tokens_revoke))
        .route("/api/mcp", post(mcp_post).get(mcp_get).delete(|| async { StatusCode::OK }))
        .route("/api/dashboard", get(dashboard_get))
        .route("/api/sync", get(sync_get).post(sync_post))
        .route("/healthz", get(|| async { "ok" }))
        .route("/api/{*rest}", axum::routing::any(|| async { StatusCode::NOT_FOUND }))
        .route("/.well-known/{*rest}", axum::routing::any(|| async { StatusCode::NOT_FOUND }))
        .layer(tower_http::compression::CompressionLayer::new())
        .layer(SetResponseHeaderLayer::if_not_present(header::CACHE_CONTROL, HeaderValue::from_static("no-store")));

    api.nest_service("/app/assets", immutable(app_assets))
        .nest_service("/app", SetResponseHeader::if_not_present(spa, header::CACHE_CONTROL, no_cache.clone()))
        .route_service("/privacy", SetResponseHeader::if_not_present(ServeFile::new(index.clone()), header::CACHE_CONTROL, no_cache.clone()))
        .route_service("/terms", SetResponseHeader::if_not_present(ServeFile::new(index), header::CACHE_CONTROL, no_cache))
        .nest_service("/_astro", immutable(landing_assets))
        .fallback_service(landing)
        .layer(SetResponseHeaderLayer::overriding(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff")))
        .layer(SetResponseHeaderLayer::overriding(header::REFERRER_POLICY, HeaderValue::from_static("no-referrer")))
        .layer(SetResponseHeaderLayer::overriding(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY")))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::CONTENT_SECURITY_POLICY,
            HeaderValue::from_static(
                "default-src 'self'; img-src 'self' data: https://*.googleusercontent.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
            ),
        ))
        .with_state(state)
}

fn err(status: StatusCode, message: impl Into<String>) -> Response {
    (status, Json(json!({ "error": message.into() }))).into_response()
}

fn internal(e: anyhow::Error) -> Response {
    tracing::error!("{e:#}");
    err(StatusCode::INTERNAL_SERVER_ERROR, "Something went wrong on our side.")
}

fn cookie(name: &'static str, value: String, max_age: time::Duration) -> Cookie<'static> {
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

async fn cookie_session(state: &AppState, jar: &CookieJar) -> Result<Option<Session>, Response> {
    let Some(token) = jar.get(SESSION_COOKIE).map(|c| c.value().to_string()) else { return Ok(None) };
    store::session_for_cookie(&state.db, &token).await.map_err(internal)
}

macro_rules! signed_in {
    ($st:expr, $jar:expr) => {
        match cookie_session(&$st, &$jar).await {
            Ok(Some(s)) => s,
            Ok(None) => return err(StatusCode::UNAUTHORIZED, "Not signed in."),
            Err(r) => return r,
        }
    };
}

fn user_agent(headers: &HeaderMap) -> Option<String> {
    headers.get(header::USER_AGENT).and_then(|v| v.to_str().ok()).map(|s| s.chars().take(300).collect())
}

fn login_error(message: &str) -> Response {
    let mut url = url::Url::parse(&format!("{}/app/", config::get().app_url)).unwrap();
    url.query_pairs_mut().append_pair("error", message);
    Redirect::to(url.as_str()).into_response()
}

fn kick_sync(st: &AppState, user: Uuid) {
    let st = st.clone();
    tokio::spawn(async move {
        let inv = st.invalidator();
        let _ = syncer::run(&st.db, user, inv).await;
    });
}

#[derive(Deserialize)]
struct AuthQuery {
    consent: Option<String>,
}

async fn auth_google(jar: CookieJar, Query(q): Query<AuthQuery>) -> Response {
    if let Some(e) = oauth::configuration_error() {
        return login_error(e);
    }
    let (verifier, challenge) = crypto::pkce_pair();
    let state = crypto::random_state();
    let jar = jar
        .add(cookie(PKCE_COOKIE, verifier, time::Duration::seconds(600)))
        .add(cookie(STATE_COOKIE, state.clone(), time::Duration::seconds(600)))
        .add(cookie(CONSENT_COOKIE, if q.consent.is_some() { "1" } else { "0" }.to_string(), time::Duration::seconds(600)));
    (jar, Redirect::to(&oauth::authorization_url(&challenge, &state, q.consent.is_some()))).into_response()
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
    let consented = jar.get(CONSENT_COOKIE).is_some_and(|c| c.value() == "1");
    let jar = jar.remove(removal(PKCE_COOKIE)).remove(removal(STATE_COOKIE)).remove(removal(CONSENT_COOKIE));

    if let Some(e) = q.error {
        let msg = if e == "access_denied" { "Accès refusé : rien à connecter.".to_string() } else { e };
        return (jar, login_error(&msg)).into_response();
    }
    let Some(code) = q.code else { return (jar, login_error("Google n'a pas renvoyé de code d'autorisation.")).into_response() };
    let state_ok = matches!((&expected, &q.state), (Some(e), Some(s)) if crypto::constant_eq(e, s));
    let (Some(verifier), true) = (verifier, state_ok) else {
        return (jar, login_error("La tentative de connexion a expiré. Réessaie.")).into_response();
    };

    let result: anyhow::Result<String> = async {
        let tokens = oauth::exchange_code(&code, &verifier).await?;
        let profile = oauth::fetch_profile(&tokens.access_token).await.ok_or_else(|| anyhow::anyhow!("Google n'a pas renvoyé ton profil."))?;
        store::sign_in(&st.db, &profile, &tokens, user_agent(&headers).as_deref()).await
    }
    .await;

    match result {
        Ok(token) => {
            let session = store::session_for_cookie(&st.db, &token).await.ok().flatten();
            let jar = jar.add(cookie(SESSION_COOKIE, token, time::Duration::days(COOKIE_MAX_AGE_DAYS)));
            let Some(s) = session else {
                return (jar, Redirect::to(&format!("{}/app/", config::get().app_url))).into_response();
            };
            if !consented && !store::has_refresh_token(&st.db, s.user_id).await {
                return (jar, Redirect::to("/api/auth/google?consent=1")).into_response();
            }
            kick_sync(&st, s.user_id);
            (jar, Redirect::to(&format!("{}/app/", config::get().app_url))).into_response()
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
    Json(json!({
        "signedIn": session.is_some(),
        "demo": session.as_ref().map(|s| s.demo).unwrap_or(false),
        "connected": session.as_ref().map(|s| s.demo || s.tokens.is_some()).unwrap_or(false),
        "profile": session.as_ref().map(|s| json!({
            "name": s.profile.name(),
            "givenName": s.profile.given_name,
            "email": s.profile.email,
            "picture": s.profile.picture,
        })),
        "configured": c.oauth_configured(),
        "demoAvailable": c.demo,
        "timeZone": c.tz.name(),
    }))
    .into_response()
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
        }
        st.invalidate(s.user_id);
    }
    if let Some(t) = jar.get(SESSION_COOKIE) {
        store::clear_session(&st.db, t.value()).await;
    }
    (jar.remove(removal(SESSION_COOKIE)), Json(json!({ "ok": true }))).into_response()
}

async fn auth_demo(State(st): State<AppState>, jar: CookieJar, headers: HeaderMap) -> Response {
    if !config::get().demo {
        return err(StatusCode::NOT_FOUND, "Le mode démo est désactivé.");
    }
    let token = match store::sign_in_demo(&st.db, user_agent(&headers).as_deref()).await {
        Ok(t) => t,
        Err(e) => return internal(e),
    };
    if let Ok(Some(s)) = store::session_for_cookie(&st.db, &token).await {
        if let Err(e) = syncer::seed_demo(&st.db, s.user_id).await {
            return internal(e);
        }
        st.invalidate(s.user_id);
    }
    (jar.add(cookie(SESSION_COOKIE, token, time::Duration::days(COOKIE_MAX_AGE_DAYS))), Json(json!({ "ok": true }))).into_response()
}

async fn load_profile(st: &AppState, user: Uuid) -> anyhow::Result<Profile> {
    let birth = store::birth_date(&st.db, user).await?.and_then(|d| NaiveDate::parse_from_str(&d, "%Y-%m-%d").ok());
    let sex = store::sex(&st.db, user).await?;
    Ok(Profile { birth, sex })
}

async fn profile_get(State(st): State<AppState>, jar: CookieJar) -> Response {
    let s = signed_in!(st, jar);
    match load_profile(&st, s.user_id).await {
        Ok(p) => Json(json!({ "birthDate": p.birth.map(|d| d.format("%Y-%m-%d").to_string()), "sex": p.sex })).into_response(),
        Err(e) => internal(e),
    }
}

async fn profile_patch(State(st): State<AppState>, jar: CookieJar, body: Bytes) -> Response {
    let s = signed_in!(st, jar);
    let body = serde_json::from_slice::<Value>(&body).unwrap_or(Value::Null);
    if let Some(v) = body.get("birthDate") {
        let parsed = match v {
            Value::Null => None,
            Value::String(d) => match NaiveDate::parse_from_str(d, "%Y-%m-%d").ok().filter(|p| *p <= Utc::now().date_naive() && p.format("%Y-%m-%d").to_string() == *d) {
                Some(p) => Some(p),
                None => return err(StatusCode::BAD_REQUEST, "birthDate must be YYYY-MM-DD in the past, or null."),
            },
            _ => return err(StatusCode::BAD_REQUEST, "birthDate must be YYYY-MM-DD in the past, or null."),
        };
        if let Err(e) = store::set_birth_date(&st.db, s.user_id, parsed).await {
            return internal(e);
        }
    }
    if let Some(v) = body.get("sex") {
        let parsed = match v {
            Value::Null => None,
            Value::String(x) if x == "male" || x == "female" => Some(x.as_str()),
            _ => return err(StatusCode::BAD_REQUEST, "sex must be \"male\", \"female\" or null."),
        };
        if let Err(e) = store::set_sex(&st.db, s.user_id, parsed).await {
            return internal(e);
        }
    }
    st.invalidate(s.user_id);
    profile_get(State(st), jar).await
}

#[derive(Deserialize)]
struct DashboardQuery {
    range: Option<i64>,
    date: Option<String>,
}

fn sync_json(info: Option<&data::SyncInfo>) -> Value {
    match info {
        Some(i) => json!({
            "status": i.status,
            "backfilled": i.backfilled,
            "lastSuccessAt": i.last_success_at.map(crate::health::time::zoned_iso),
            "lastAttemptAt": i.last_attempt_at.map(crate::health::time::zoned_iso),
            "error": i.last_error,
            "partialFailures": i.partial_failures,
        }),
        None => json!({ "status": "never", "backfilled": false }),
    }
}

async fn dashboard_get(State(st): State<AppState>, jar: CookieJar, headers: HeaderMap, Query(q): Query<DashboardQuery>) -> Response {
    let s = signed_in!(st, jar);
    let range = match q.range.unwrap_or(30) {
        r @ (7 | 14 | 30 | 90) => r,
        _ => return err(StatusCode::BAD_REQUEST, "range must be 7, 14, 30 or 90."),
    };

    let info = match data::sync_info(&st.db, s.user_id).await {
        Ok(i) => i,
        Err(e) => return internal(e),
    };
    if s.demo {
        if let Err(e) = syncer::seed_demo(&st.db, s.user_id).await {
            return internal(e);
        }
    } else if info.is_none() || info.as_ref().is_some_and(|i| i.last_success_at.is_none() && i.status != "running") {
        kick_sync(&st, s.user_id);
    }

    let profile = match load_profile(&st, s.user_id).await {
        Ok(p) => p,
        Err(e) => return internal(e),
    };
    let prefs = match settings::load(&st.db, s.user_id).await {
        Ok(p) => p,
        Err(e) => return internal(e),
    };
    let date = match q.date.as_deref().filter(|d| !d.is_empty()) {
        None => None,
        Some(d) => match NaiveDate::parse_from_str(d, "%Y-%m-%d") {
            Ok(d) => Some(d),
            Err(_) => return err(StatusCode::BAD_REQUEST, "date must be YYYY-MM-DD."),
        },
    };
    let now = Utc::now();
    let mut hasher = Sha256::new();
    hasher.update(format!(
        "{}|{}|{}|{:?}|{:?}|{}|{:?}|{:?}|{}",
        *BOOT_ID,
        s.user_id,
        range,
        date,
        serde_json::to_string(&prefs).unwrap_or_default(),
        local_date(now),
        profile.birth,
        profile.sex,
        info.as_ref().map(|i| format!("{}|{}|{:?}", i.revision, i.status, i.last_success_at)).unwrap_or_default()
    ));
    let etag = format!("\"{}\"", &hex(&hasher.finalize())[..20]);

    let not_modified = headers.get(header::IF_NONE_MATCH).and_then(|v| v.to_str().ok()).is_some_and(|v| v == etag);
    if not_modified {
        return (StatusCode::NOT_MODIFIED, [(header::ETAG, etag), (header::CACHE_CONTROL, "private, no-cache".into())]).into_response();
    }

    let key = (s.user_id, range, date);
    let cached = st.rendered.lock().unwrap().get(&key).filter(|(e, _)| *e == etag).map(|(_, b)| b.clone());
    let body = match cached {
        Some(b) => b,
        None => {
            let since = add_days(start_of_day(now), -(dashboard::HISTORY_DAYS - 1));
            let history = match data::load(&st.db, s.user_id, since).await {
                Ok(h) => h,
                Err(e) => return internal(e),
            };
            let goals = prefs.goals();
            let mut payload = dashboard::build(&history, &goals, &profile, range, date, now);
            payload["settings"] = json!(prefs);
            payload["sync"] = sync_json(info.as_ref());
            payload["demo"] = json!(s.demo);
            payload["generatedAt"] = json!(crate::health::time::zoned_iso(now));
            payload["devices"] = json!(history.devices.iter().map(|d| d.display_name.clone()).collect::<Vec<_>>());
            let bytes = Bytes::from(serde_json::to_vec(&payload).unwrap_or_default());
            st.rendered.lock().unwrap().insert(key, (etag.clone(), bytes.clone()));
            bytes
        }
    };

    Response::builder()
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::ETAG, etag)
        .header(header::CACHE_CONTROL, "private, no-cache")
        .body(Body::from(body))
        .unwrap()
}

static BOOT_ID: std::sync::LazyLock<u128> = std::sync::LazyLock::new(|| std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or_default());

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

async fn sync_get(State(st): State<AppState>, jar: CookieJar) -> Response {
    let s = signed_in!(st, jar);
    match data::sync_info(&st.db, s.user_id).await {
        Ok(i) => Json(sync_json(i.as_ref())).into_response(),
        Err(e) => internal(e),
    }
}

async fn sync_post(State(st): State<AppState>, jar: CookieJar) -> Response {
    let s = signed_in!(st, jar);
    if s.demo {
        return Json(json!({ "status": "idle", "demo": true })).into_response();
    }
    if s.tokens.is_none() {
        return err(StatusCode::UNAUTHORIZED, "Connexion Google expirée. Reconnecte-toi.");
    }
    kick_sync(&st, s.user_id);
    (StatusCode::ACCEPTED, Json(json!({ "status": "running" }))).into_response()
}

async fn settings_get(State(st): State<AppState>, jar: CookieJar) -> Response {
    let s = signed_in!(st, jar);
    match settings::load(&st.db, s.user_id).await {
        Ok(v) => Json(v).into_response(),
        Err(e) => internal(e),
    }
}

async fn settings_patch(State(st): State<AppState>, jar: CookieJar, body: Bytes) -> Response {
    let s = signed_in!(st, jar);
    let patch: settings::Patch = match serde_json::from_slice(&body) {
        Ok(p) => p,
        Err(_) => return err(StatusCode::BAD_REQUEST, "Invalid settings payload."),
    };
    if let Err(m) = settings::validate(&patch) {
        return err(StatusCode::BAD_REQUEST, m);
    }
    match settings::save(&st.db, s.user_id, patch).await {
        Ok(v) => {
            st.invalidate(s.user_id);
            Json(v).into_response()
        }
        Err(e) => internal(e),
    }
}

async fn account_delete(State(st): State<AppState>, jar: CookieJar) -> Response {
    let s = signed_in!(st, jar);
    if s.demo {
        return err(StatusCode::BAD_REQUEST, "The demo account cannot be deleted.");
    }
    if let Some(t) = &s.tokens {
        oauth::revoke(t.refresh_token.as_deref().unwrap_or(&t.access_token)).await;
    }
    if let Err(e) = settings::delete_user(&st.db, s.user_id).await {
        return internal(e);
    }
    st.invalidate(s.user_id);
    (jar.remove(removal(SESSION_COOKIE)), Json(json!({ "ok": true }))).into_response()
}

#[derive(Deserialize)]
struct IdQuery {
    id: Option<String>,
}

#[derive(Deserialize)]
struct TokenQuery {
    token: Option<String>,
}

fn bearer(headers: &HeaderMap) -> Option<String> {
    let h = headers.get(header::AUTHORIZATION)?.to_str().ok()?;
    (h.len() > 7 && h[..7].eq_ignore_ascii_case("bearer ")).then(|| h[7..].trim().to_string())
}

async fn tokens_list(State(st): State<AppState>, jar: CookieJar) -> Response {
    let s = signed_in!(st, jar);
    match store::list_mcp_tokens(&st.db, s.user_id).await {
        Ok(tokens) => Json(json!({ "tokens": tokens, "demo": s.demo })).into_response(),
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
            Json(json!({ "token": token, "url": url, "summary": summary, "demo": s.demo })).into_response()
        }
        Err(e) => internal(e),
    }
}

async fn tokens_revoke(State(st): State<AppState>, jar: CookieJar, Query(q): Query<IdQuery>) -> Response {
    let s = signed_in!(st, jar);
    let Some(id) = q.id.and_then(|i| uuid::Uuid::parse_str(&i).ok()) else { return err(StatusCode::BAD_REQUEST, "Missing token id.") };
    match store::revoke_mcp_token(&st.db, s.user_id, id).await {
        Ok(true) => Json(json!({ "ok": true })).into_response(),
        Ok(false) => err(StatusCode::NOT_FOUND, "No such token."),
        Err(e) => internal(e),
    }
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
    Json(out).into_response()
}

async fn mcp_get() -> Response {
    (StatusCode::METHOD_NOT_ALLOWED, [(header::ALLOW, "POST")]).into_response()
}
