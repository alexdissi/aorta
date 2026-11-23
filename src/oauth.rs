//! Google OAuth 2.0: authorization code + PKCE. The client secret stays on
//! the server; tokens never reach the browser.

use serde::Deserialize;

use crate::config;
use crate::google::client::http;

const AUTHORIZATION_ENDPOINT: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT: &str = "https://oauth2.googleapis.com/token";
const REVOCATION_ENDPOINT: &str = "https://oauth2.googleapis.com/revoke";
const USERINFO_ENDPOINT: &str = "https://openidconnect.googleapis.com/v1/userinfo";

const P: &str = "https://www.googleapis.com/auth/googlehealth";

/// Read-only, and nothing the tools do not use: all Health scopes are restricted.
pub fn scopes() -> Vec<String> {
    vec![
        "openid".into(),
        "email".into(),
        "profile".into(),
        format!("{P}.activity_and_fitness.readonly"),
        format!("{P}.health_metrics_and_measurements.readonly"),
        format!("{P}.sleep.readonly"),
        format!("{P}.profile.readonly"),
    ]
}

pub fn configuration_error() -> Option<&'static str> {
    let c = config::get();
    if c.google_client_id.is_none() {
        Some("GOOGLE_CLIENT_ID is not set.")
    } else if c.google_client_secret.is_none() {
        Some("GOOGLE_CLIENT_SECRET is not set. Web OAuth clients require one.")
    } else {
        None
    }
}

pub fn authorization_url(challenge: &str, state: &str) -> String {
    let c = config::get();
    let mut url = url::Url::parse(AUTHORIZATION_ENDPOINT).unwrap();
    url.query_pairs_mut()
        .append_pair("client_id", c.google_client_id.as_deref().unwrap_or_default())
        .append_pair("redirect_uri", &c.redirect_uri())
        .append_pair("response_type", "code")
        .append_pair("scope", &scopes().join(" "))
        .append_pair("code_challenge", challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", state)
        // A refresh token is only returned on first consent unless asked.
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent");
    url.into()
}

#[derive(Clone, Debug)]
pub struct AuthTokens {
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_at: chrono::DateTime<chrono::Utc>,
    pub scopes: Vec<String>,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: Option<String>,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
    scope: Option<String>,
    error: Option<String>,
    error_description: Option<String>,
}

pub async fn exchange_code(code: &str, verifier: &str) -> anyhow::Result<AuthTokens> {
    let redirect = config::get().redirect_uri();
    token_request(&[("grant_type", "authorization_code"), ("code", code), ("code_verifier", verifier), ("redirect_uri", &redirect)]).await
}

pub async fn refresh_tokens(refresh_token: &str) -> anyhow::Result<AuthTokens> {
    let mut t = token_request(&[("grant_type", "refresh_token"), ("refresh_token", refresh_token)]).await?;
    // A refresh response omits the refresh token; the existing one stays valid.
    t.refresh_token = t.refresh_token.or_else(|| Some(refresh_token.to_string()));
    Ok(t)
}

async fn token_request(fields: &[(&str, &str)]) -> anyhow::Result<AuthTokens> {
    let c = config::get();
    let mut form: Vec<(&str, &str)> = fields.to_vec();
    form.push(("client_id", c.google_client_id.as_deref().unwrap_or_default()));
    form.push(("client_secret", c.google_client_secret.as_deref().unwrap_or_default()));
    let resp = http().post(TOKEN_ENDPOINT).form(&form).send().await?;
    let status = resp.status();
    let body: TokenResponse = resp.json().await.unwrap_or(TokenResponse {
        access_token: None,
        refresh_token: None,
        expires_in: None,
        scope: None,
        error: None,
        error_description: None,
    });
    let Some(access_token) = body.access_token.filter(|_| status.is_success()) else {
        anyhow::bail!(body.error_description.or(body.error).unwrap_or_else(|| format!("Token endpoint returned {}.", status.as_u16())));
    };
    Ok(AuthTokens {
        access_token,
        refresh_token: body.refresh_token,
        // A minute of slack so a token never expires mid-request.
        expires_at: chrono::Utc::now() + chrono::Duration::seconds(body.expires_in.unwrap_or(3600) - 60),
        scopes: body.scope.map(|s| s.split(' ').map(str::to_string).collect()).unwrap_or_default(),
    })
}

pub async fn revoke(token: &str) {
    let _ = http().post(REVOCATION_ENDPOINT).form(&[("token", token)]).send().await;
}

#[derive(Clone, Debug, Default)]
pub struct UserProfile {
    pub subject: String,
    pub given_name: Option<String>,
    pub family_name: Option<String>,
    pub email: Option<String>,
    pub picture: Option<String>,
}

impl UserProfile {
    pub fn name(&self) -> Option<String> {
        let n = [self.given_name.as_deref(), self.family_name.as_deref()].into_iter().flatten().collect::<Vec<_>>().join(" ");
        (!n.is_empty()).then_some(n)
    }
}

pub async fn fetch_profile(access_token: &str) -> Option<UserProfile> {
    #[derive(Deserialize)]
    struct Body {
        sub: Option<String>,
        given_name: Option<String>,
        family_name: Option<String>,
        email: Option<String>,
        picture: Option<String>,
    }
    let resp = http().get(USERINFO_ENDPOINT).bearer_auth(access_token).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let b: Body = resp.json().await.ok()?;
    Some(UserProfile { subject: b.sub?, given_name: b.given_name, family_name: b.family_name, email: b.email, picture: b.picture })
}
