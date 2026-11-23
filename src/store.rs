//! Everything remembered between requests: users, the Google grant (encrypted
//! at rest), browser sessions and MCP tokens (keyed hashes only), and the last
//! snapshot per user. Ported from Lumen's `lib/auth/session.ts` and `cache.ts`.

use chrono::{DateTime, Duration, Utc};
use serde::Serialize;
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::crypto::{decrypt_secret, encrypt_secret, hash_token, preview_token, random_token};
use crate::health::models::HealthSnapshot;
use crate::oauth::{self, AuthTokens, UserProfile};

/// Sliding: every day of use pushes the expiry out again.
const SESSION_DAYS: i64 = 90;
const DEMO_SUBJECT: &str = "aorta:demo";

#[derive(Clone, Debug)]
pub struct Session {
    pub user_id: Uuid,
    pub tokens: Option<AuthTokens>,
    pub profile: UserProfile,
    pub demo: bool,
}

fn expiry() -> DateTime<Utc> {
    Utc::now() + Duration::days(SESSION_DAYS)
}

fn tokens_of(row: &sqlx::postgres::PgRow) -> Option<AuthTokens> {
    let access: Option<String> = row.try_get("access_token").ok()?;
    let access_token = decrypt_secret(&access?)?;
    let refresh: Option<String> = row.try_get("refresh_token").ok().flatten();
    Some(AuthTokens {
        access_token,
        refresh_token: refresh.and_then(|r| decrypt_secret(&r)),
        expires_at: row.try_get::<Option<DateTime<Utc>>, _>("expires_at").ok().flatten()?,
        scopes: row.try_get::<Option<Vec<String>>, _>("scopes").ok().flatten().unwrap_or_default(),
    })
}

fn profile_of(row: &sqlx::postgres::PgRow) -> UserProfile {
    UserProfile {
        subject: row.get("google_subject"),
        given_name: row.get("prenom"),
        family_name: row.get("nom"),
        email: row.get("email"),
        picture: row.get("picture"),
    }
}

const USER_COLUMNS: &str = "u.id AS user_id, u.google_subject, u.prenom, u.nom, u.email, u.picture, u.demo AS user_demo, \
     g.access_token, g.refresh_token, g.expires_at, g.scopes";

async fn load_user(db: &PgPool, user_id: Uuid) -> anyhow::Result<Option<Session>> {
    let row = sqlx::query(&format!(
        "SELECT {USER_COLUMNS} FROM users u LEFT JOIN google_accounts g ON g.user_id = u.id WHERE u.id = $1"
    ))
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    Ok(row.map(|r| Session { user_id: r.get("user_id"), tokens: tokens_of(&r), profile: profile_of(&r), demo: r.get("user_demo") }))
}

/// The browser's session, from the opaque cookie token.
pub async fn session_for_cookie(db: &PgPool, token: &str) -> anyhow::Result<Option<Session>> {
    let row = sqlx::query(&format!(
        "SELECT s.id AS session_id, s.demo AS session_demo, s.expires_at AS session_expires, s.last_seen_at, {USER_COLUMNS} \
         FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN google_accounts g ON g.user_id = u.id \
         WHERE s.token_hash = $1"
    ))
    .bind(hash_token(token))
    .fetch_optional(db)
    .await?;
    let Some(r) = row else { return Ok(None) };
    let expires: DateTime<Utc> = r.get("session_expires");
    if expires <= Utc::now() {
        return Ok(None);
    }
    // Touch at most once a day: a write per request buys nothing.
    let last_seen: DateTime<Utc> = r.get("last_seen_at");
    if Utc::now() - last_seen > Duration::hours(24) {
        let id: Uuid = r.get("session_id");
        let _ = sqlx::query("UPDATE sessions SET last_seen_at = now(), expires_at = $2 WHERE id = $1").bind(id).bind(expiry()).execute(db).await;
    }
    let session_demo: bool = r.get("session_demo");
    let user_demo: bool = r.get("user_demo");
    Ok(Some(Session { user_id: r.get("user_id"), tokens: tokens_of(&r), profile: profile_of(&r), demo: session_demo || user_demo }))
}

/// Claude's credential → the user it names. Opaque, never expires on its
/// own, and grants nothing by itself: the *current* Google token is read per call.
pub async fn session_for_mcp_token(db: &PgPool, token: &str) -> anyhow::Result<Option<Session>> {
    if token.is_empty() {
        return Ok(None);
    }
    let row = sqlx::query("SELECT id, user_id FROM mcp_tokens WHERE token_hash = $1 AND revoked_at IS NULL")
        .bind(hash_token(token))
        .fetch_optional(db)
        .await?;
    let Some(r) = row else { return Ok(None) };
    let id: Uuid = r.get("id");
    // Off the request path, and at most once a minute per token.
    let pool = db.clone();
    tokio::spawn(async move {
        let _ = sqlx::query(
            "UPDATE mcp_tokens SET last_used_at = now() WHERE id = $1 \
             AND (last_used_at IS NULL OR last_used_at < now() - interval '1 minute')",
        )
        .bind(id)
        .execute(&pool)
        .await;
    });
    load_user(db, r.get("user_id")).await
}

async fn upsert_user(db: &PgPool, p: &UserProfile, demo: bool) -> anyhow::Result<Uuid> {
    Ok(sqlx::query_scalar(
        "INSERT INTO users (google_subject, prenom, nom, picture, email, demo) VALUES ($1, $2, $3, $4, $5, $6) \
         ON CONFLICT (google_subject) DO UPDATE SET prenom = excluded.prenom, nom = excluded.nom, \
         picture = excluded.picture, email = excluded.email, updated_at = now() RETURNING id",
    )
    .bind(&p.subject)
    .bind(&p.given_name)
    .bind(&p.family_name)
    .bind(&p.picture)
    .bind(&p.email)
    .bind(demo)
    .fetch_one(db)
    .await?)
}

async fn store_tokens(db: &PgPool, user_id: Uuid, t: &AuthTokens) -> anyhow::Result<()> {
    sqlx::query(
        "INSERT INTO google_accounts (user_id, access_token, refresh_token, expires_at, scopes, updated_at) \
         VALUES ($1, $2, $3, $4, $5, now()) ON CONFLICT (user_id) DO UPDATE SET \
         access_token = excluded.access_token, \
         refresh_token = coalesce(excluded.refresh_token, google_accounts.refresh_token), \
         expires_at = excluded.expires_at, scopes = excluded.scopes, updated_at = now()",
    )
    .bind(user_id)
    .bind(encrypt_secret(&t.access_token))
    .bind(t.refresh_token.as_deref().map(encrypt_secret))
    .bind(t.expires_at)
    .bind(&t.scopes)
    .execute(db)
    .await?;
    Ok(())
}

/// New browser session; returns the cookie's plaintext token.
async fn issue_session(db: &PgPool, user_id: Uuid, demo: bool, user_agent: Option<&str>) -> anyhow::Result<String> {
    let token = random_token();
    sqlx::query("INSERT INTO sessions (user_id, token_hash, demo, user_agent, expires_at) VALUES ($1, $2, $3, $4, $5)")
        .bind(user_id)
        .bind(hash_token(&token))
        .bind(demo)
        .bind(user_agent)
        .bind(expiry())
        .execute(db)
        .await?;
    Ok(token)
}

pub async fn sign_in(db: &PgPool, profile: &UserProfile, tokens: &AuthTokens, user_agent: Option<&str>) -> anyhow::Result<String> {
    let user = upsert_user(db, profile, false).await?;
    store_tokens(db, user, tokens).await?;
    let cookie = issue_session(db, user, false, user_agent).await?;
    let _ = sqlx::query("DELETE FROM sessions WHERE expires_at < now()").execute(db).await;
    Ok(cookie)
}

pub async fn sign_in_demo(db: &PgPool, user_agent: Option<&str>) -> anyhow::Result<String> {
    let profile = UserProfile {
        subject: DEMO_SUBJECT.into(),
        given_name: Some("Demo".into()),
        family_name: Some("Aorta".into()),
        email: Some("demo@aorta.local".into()),
        picture: None,
    };
    let user = upsert_user(db, &profile, true).await?;
    issue_session(db, user, true, user_agent).await
}

pub async fn clear_session(db: &PgPool, token: &str) {
    let _ = sqlx::query("DELETE FROM sessions WHERE token_hash = $1").bind(hash_token(token)).execute(db).await;
}

/// The grant is gone: drop it, every MCP token minted against it, and every session.
pub async fn forget_google_account(db: &PgPool, user_id: Uuid) -> anyhow::Result<()> {
    sqlx::query("DELETE FROM google_accounts WHERE user_id = $1").bind(user_id).execute(db).await?;
    revoke_all_mcp_tokens(db, user_id).await?;
    sqlx::query("DELETE FROM sessions WHERE user_id = $1").bind(user_id).execute(db).await?;
    Ok(())
}

/// A usable Google access token, refreshing (and persisting) when expired.
pub async fn valid_access_token(db: &PgPool, user_id: Uuid) -> anyhow::Result<Option<String>> {
    let row = sqlx::query("SELECT access_token, refresh_token, expires_at, scopes FROM google_accounts WHERE user_id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?;
    let Some(current) = row.as_ref().and_then(tokens_of) else { return Ok(None) };
    if current.expires_at > Utc::now() {
        return Ok(Some(current.access_token));
    }
    let Some(refresh) = current.refresh_token else { return Ok(None) };
    let refreshed = oauth::refresh_tokens(&refresh).await?;
    store_tokens(db, user_id, &refreshed).await?;
    Ok(Some(refreshed.access_token))
}

// MARK: - MCP tokens

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpTokenSummary {
    pub id: Uuid,
    pub preview: String,
    pub label: Option<String>,
    pub created_at: String,
    pub last_used_at: Option<String>,
}

fn summary(r: &sqlx::postgres::PgRow) -> McpTokenSummary {
    let iso = |t: DateTime<Utc>| crate::health::time::iso_utc(t);
    McpTokenSummary {
        id: r.get("id"),
        preview: r.get("preview"),
        label: r.get("label"),
        created_at: iso(r.get("created_at")),
        last_used_at: r.get::<Option<DateTime<Utc>>, _>("last_used_at").map(iso),
    }
}

/// The plaintext exists only in this return value: shown once, never stored.
pub async fn mint_mcp_token(db: &PgPool, user_id: Uuid, label: Option<&str>) -> anyhow::Result<(String, McpTokenSummary)> {
    let token = random_token();
    let row = sqlx::query(
        "INSERT INTO mcp_tokens (user_id, token_hash, preview, label) VALUES ($1, $2, $3, $4) \
         RETURNING id, preview, label, created_at, last_used_at",
    )
    .bind(user_id)
    .bind(hash_token(&token))
    .bind(preview_token(&token))
    .bind(label)
    .fetch_one(db)
    .await?;
    Ok((token, summary(&row)))
}

pub async fn list_mcp_tokens(db: &PgPool, user_id: Uuid) -> anyhow::Result<Vec<McpTokenSummary>> {
    let rows = sqlx::query(
        "SELECT id, preview, label, created_at, last_used_at FROM mcp_tokens \
         WHERE user_id = $1 AND revoked_at IS NULL ORDER BY created_at DESC",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?;
    Ok(rows.iter().map(summary).collect())
}

pub async fn revoke_mcp_token(db: &PgPool, user_id: Uuid, id: Uuid) -> anyhow::Result<bool> {
    let r = sqlx::query("UPDATE mcp_tokens SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL")
        .bind(id)
        .bind(user_id)
        .execute(db)
        .await?;
    Ok(r.rows_affected() > 0)
}

pub async fn revoke_all_mcp_tokens(db: &PgPool, user_id: Uuid) -> anyhow::Result<()> {
    sqlx::query("UPDATE mcp_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL").bind(user_id).execute(db).await?;
    Ok(())
}

// MARK: - Profile

pub async fn birth_date(db: &PgPool, user_id: Uuid) -> anyhow::Result<Option<String>> {
    let d: Option<chrono::NaiveDate> =
        sqlx::query_scalar("SELECT birth_date FROM users WHERE id = $1").bind(user_id).fetch_optional(db).await?.flatten();
    Ok(d.map(|d| d.format("%Y-%m-%d").to_string()))
}

pub async fn sex(db: &PgPool, user_id: Uuid) -> anyhow::Result<Option<String>> {
    Ok(sqlx::query_scalar("SELECT sex FROM users WHERE id = $1").bind(user_id).fetch_optional(db).await?.flatten())
}

pub async fn set_sex(db: &PgPool, user_id: Uuid, sex: Option<&str>) -> anyhow::Result<()> {
    sqlx::query("UPDATE users SET sex = $2, updated_at = now() WHERE id = $1").bind(user_id).bind(sex).execute(db).await?;
    Ok(())
}

pub async fn set_birth_date(db: &PgPool, user_id: Uuid, d: Option<chrono::NaiveDate>) -> anyhow::Result<()> {
    sqlx::query("UPDATE users SET birth_date = $2, updated_at = now() WHERE id = $1").bind(user_id).bind(d).execute(db).await?;
    Ok(())
}

// MARK: - Snapshot cache

pub async fn read_cached_snapshot(db: &PgPool, user_id: Uuid) -> anyhow::Result<Option<(i32, serde_json::Value)>> {
    let row = sqlx::query("SELECT days, payload FROM health_snapshots WHERE user_id = $1").bind(user_id).fetch_optional(db).await?;
    Ok(row.map(|r| (r.get("days"), r.get("payload"))))
}

/// A narrower fold never shrinks a wider stored one.
pub async fn write_cached_snapshot(db: &PgPool, user_id: Uuid, days: i64, s: &HealthSnapshot) -> anyhow::Result<()> {
    sqlx::query(
        "INSERT INTO health_snapshots (user_id, days, payload, synced_at) VALUES ($1, $2, $3, $4) \
         ON CONFLICT (user_id) DO UPDATE SET days = excluded.days, payload = excluded.payload, \
         synced_at = excluded.synced_at, updated_at = now() WHERE excluded.days >= health_snapshots.days",
    )
    .bind(user_id)
    .bind(days as i32)
    .bind(serde_json::to_value(s)?)
    .bind(s.synced_at)
    .execute(db)
    .await?;
    Ok(())
}
