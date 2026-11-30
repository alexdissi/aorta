//! Everything read from the environment, once, at boot.

use std::sync::OnceLock;

use chrono_tz::Tz;

#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Goals {
    pub steps: f64,
    pub zone_minutes: f64,
    pub sleep_minutes: f64,
}

#[derive(Debug)]
pub struct Config {
    /// Public origin, e.g. `https://aorta.example.com`. Builds the OAuth
    /// redirect URI and the MCP icon URLs.
    pub app_url: String,
    pub google_client_id: Option<String>,
    pub google_client_secret: Option<String>,
    pub session_secret: String,
    pub database_url: String,
    pub bind: String,
    /// The wearer's zone: days are cut at *their* midnight and every
    /// timestamp handed to Claude is written on their clock.
    pub tz: Tz,
    pub goals: Goals,
    /// "Explore with sample data". Off unless asked for.
    pub demo: bool,
}

static CONFIG: OnceLock<Config> = OnceLock::new();

pub fn get() -> &'static Config {
    CONFIG.get().expect("config not loaded")
}

fn var(name: &str) -> Option<String> {
    std::env::var(name).ok().map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

fn goal(name: &str, fallback: f64) -> f64 {
    var(name)
        .and_then(|v| v.parse::<f64>().ok())
        .filter(|v| v.is_finite() && *v > 0.0)
        .unwrap_or(fallback)
}

fn real(v: Option<String>) -> Option<String> {
    v.filter(|v| !v.starts_with("YOUR_"))
}

pub fn load() -> anyhow::Result<&'static Config> {
    let session_secret = var("SESSION_SECRET").unwrap_or_default();
    if session_secret.len() < 16 || session_secret.starts_with("YOUR_") {
        anyhow::bail!("SESSION_SECRET is missing or too short (32+ characters: openssl rand -base64 32).");
    }
    let database_url = var("DATABASE_URL").ok_or_else(|| anyhow::anyhow!("DATABASE_URL is not set."))?;

    // A process that resolves to UTC is a datacenter default, not anyone's
    // bedside clock.
    let zone = var("AORTA_TIMEZONE")
        .or_else(|| var("TZ").filter(|z| z != "UTC" && z != "Etc/UTC"))
        .unwrap_or_else(|| "Europe/Paris".into());
    let tz: Tz = zone
        .parse()
        .map_err(|_| anyhow::anyhow!("AORTA_TIMEZONE '{zone}' is not an IANA zone."))?;

    let config = Config {
        app_url: var("APP_URL")
            .unwrap_or_else(|| "http://localhost:8080".into())
            .trim_end_matches('/')
            .to_string(),
        google_client_id: real(var("GOOGLE_CLIENT_ID")),
        google_client_secret: real(var("GOOGLE_CLIENT_SECRET")),
        session_secret,
        database_url,
        bind: var("BIND").unwrap_or_else(|| "0.0.0.0:8080".into()),
        tz,
        goals: Goals {
            steps: goal("AORTA_GOAL_STEPS", 10_000.0),
            zone_minutes: goal("AORTA_GOAL_ZONE_MINUTES", 22.0),
            sleep_minutes: goal("AORTA_GOAL_SLEEP_MINUTES", 480.0),
        },
        demo: matches!(var("AORTA_DEMO").as_deref(), Some("1" | "true" | "yes")),
    };
    Ok(CONFIG.get_or_init(|| config))
}

impl Config {
    pub fn oauth_configured(&self) -> bool {
        self.google_client_id.is_some() && self.google_client_secret.is_some()
    }
    pub fn redirect_uri(&self) -> String {
        format!("{}/api/auth/callback", self.app_url)
    }
    pub fn secure_cookies(&self) -> bool {
        self.app_url.starts_with("https://")
    }
}
