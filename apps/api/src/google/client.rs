//! Live client for `https://health.googleapis.com/v4`: build the request,
//! attach the bearer token, follow pagination, map failures. No domain logic.

use std::sync::OnceLock;
use std::time::Duration;

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use super::dto::*;
use crate::health::time::{civil, iso_utc};

const BASE_URL: &str = "https://health.googleapis.com/v4/users/me";
const MAX_RETRIES: u32 = 3;
const BASE_RETRY_DELAY_MS: u64 = 1_000;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
pub const ALL_SOURCES: &str = "users/me/dataSourceFamilies/all-sources";

pub fn http() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .user_agent(concat!("aorta/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("http client")
    })
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum ErrorKind {
    Unauthorized,
    Forbidden,
    RateLimited,
    TimedOut,
    Server,
    Transport,
}

#[derive(Clone, Debug)]
pub struct HealthError {
    pub kind: ErrorKind,
    pub message: String,
    pub status: u16,
}

impl std::fmt::Display for HealthError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}
impl std::error::Error for HealthError {}

impl HealthError {
    fn new(kind: ErrorKind, status: u16, message: &str) -> Self {
        let message = match kind {
            ErrorKind::Unauthorized => "Your Google session expired. Please sign in again.".to_string(),
            ErrorKind::Forbidden if message.is_empty() => "Google denied access to this health data.".to_string(),
            ErrorKind::Forbidden => message.to_string(),
            ErrorKind::RateLimited => "Too many requests to Google Health. Try again in a moment.".to_string(),
            ErrorKind::TimedOut => "Google Health took too long to answer.".to_string(),
            ErrorKind::Server if message.is_empty() => format!("Google Health returned HTTP {status}."),
            ErrorKind::Server => message.to_string(),
            ErrorKind::Transport => "Couldn't reach Google Health. Check your connection.".to_string(),
        };
        Self { kind, message, status }
    }
    fn transient(&self) -> bool {
        match self.kind {
            ErrorKind::RateLimited | ErrorKind::Transport | ErrorKind::TimedOut => true,
            ErrorKind::Server => self.status >= 500,
            _ => false,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Window {
    pub start: DateTime<Utc>,
    pub end: DateTime<Utc>,
}

fn window(path: &str, field: &str, start: DateTime<Utc>, end: DateTime<Utc>) -> String {
    let e = format!("{}.{}", filter_field(path), field);
    format!("{e} >= \"{}\" AND {e} < \"{}\"", iso_utc(start), iso_utc(end))
}

fn civil_window(path: &str, field: &str, start: DateTime<Utc>, end: DateTime<Utc>) -> String {
    let e = format!("{}.{}", filter_field(path), field);
    format!("{e} >= \"{}\" AND {e} < \"{}\"", civil(start), civil(end))
}

pub fn filter_for(path: &str, kind: TimeFilter, start: DateTime<Utc>, end: DateTime<Utc>) -> Option<String> {
    match kind {
        TimeFilter::Interval => Some(window(path, "interval.start_time", start, end)),
        TimeFilter::CivilInterval => Some(civil_window(path, "interval.civil_start_time", start, end)),
        TimeFilter::Sample => Some(window(path, "sample_time.physical_time", start, end)),
        TimeFilter::SessionEnd => Some(window(path, "interval.end_time", start, end)),
        TimeFilter::Unsupported => None,
    }
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbeResult {
    pub label: String,
    pub url: String,
    pub status: i32,
    pub body_preview: String,
}

pub struct GoogleHealthClient {
    token: String,
}

impl GoogleHealthClient {
    pub fn new(token: impl Into<String>) -> Self {
        Self { token: token.into() }
    }

    pub async fn list<T>(
        &self,
        payload: &PayloadType<T>,
        window: Option<Window>,
        page_size: u32,
        max_pages: u32,
    ) -> Result<Vec<DataPoint<T>>, HealthError> {
        let filter = window.and_then(|w| filter_for(payload.path, payload.time_filter, w.start, w.end));
        let mut collected = Vec::new();
        let mut page_token: Option<String> = None;
        let mut page = 0;
        loop {
            let mut url = url::Url::parse(&format!("{BASE_URL}/dataTypes/{}/dataPoints", payload.path)).unwrap();
            {
                let mut q = url.query_pairs_mut();
                q.append_pair("pageSize", &page_size.to_string());
                if let Some(f) = &filter {
                    q.append_pair("filter", f);
                }
                if let Some(t) = &page_token {
                    q.append_pair("pageToken", t);
                }
            }
            let body = self.send(reqwest::Method::GET, url.as_str(), None).await?;
            let (points, next) = decode_page(payload, &body);
            collected.extend(points);
            // An empty page is not the end: follow the token.
            page_token = next;
            page += 1;
            if page_token.is_none() || page >= max_pages {
                break;
            }
        }
        Ok(collected)
    }

    pub async fn daily_roll_up<T>(
        &self,
        rollup: &RollupType<T>,
        start_day: DateTime<Utc>,
        end_day: DateTime<Utc>,
    ) -> Result<Vec<RollupPoint<T>>, HealthError> {
        let body = json!({
            "range": { "start": civil_json(start_day), "end": civil_json(end_day) },
            "windowSizeDays": 1,
            "dataSourceFamily": ALL_SOURCES,
        });
        let url = format!("{BASE_URL}/dataTypes/{}/dataPoints:dailyRollUp", rollup.path);
        let page = self.send(reqwest::Method::POST, &url, Some(body)).await?;
        Ok(decode_rollup_page(rollup, &page))
    }

    pub async fn paired_devices(&self) -> Result<Vec<crate::health::models::PairedDevice>, HealthError> {
        Ok(decode_paired_devices(&self.send(reqwest::Method::GET, &format!("{BASE_URL}/pairedDevices"), None).await?))
    }

    /// Raw outcome instead of decoding: tells "no data" from "wrong request".
    pub async fn probe(&self, label: &str, path: &str, params: &[(&str, String)], preview_limit: usize) -> ProbeResult {
        let mut url = url::Url::parse(&format!("{BASE_URL}/{path}")).unwrap();
        if !params.is_empty() {
            let mut q = url.query_pairs_mut();
            for (k, v) in params {
                q.append_pair(k, v);
            }
        }
        let url = url.to_string();
        match http().get(&url).bearer_auth(&self.token).header("Accept", "application/json").send().await {
            Ok(r) => {
                let status = r.status().as_u16() as i32;
                let text = r.text().await.unwrap_or_default();
                let body: String = text.chars().take(preview_limit).collect();
                ProbeResult { label: label.into(), url, status, body_preview: if body.is_empty() { "<empty body>".into() } else { body } }
            }
            Err(e) => ProbeResult { label: label.into(), url, status: -1, body_preview: e.to_string() },
        }
    }

    /// Backs off on transient failures — Google's aggregation endpoints
    /// intermittently blow their own deadline.
    async fn send(&self, method: reqwest::Method, url: &str, body: Option<Value>) -> Result<Json, HealthError> {
        let mut attempt = 0;
        loop {
            match self.perform(method.clone(), url, body.as_ref()).await {
                Err(e) if e.transient() && attempt < MAX_RETRIES => {
                    attempt += 1;
                    tokio::time::sleep(Duration::from_millis(BASE_RETRY_DELAY_MS * 2u64.pow(attempt - 1))).await;
                }
                other => return other,
            }
        }
    }

    async fn perform(&self, method: reqwest::Method, url: &str, body: Option<&Value>) -> Result<Json, HealthError> {
        let mut req = http().request(method, url).bearer_auth(&self.token).header("Accept", "application/json");
        if let Some(b) = body {
            req = req.json(b);
        }
        let resp = req.send().await.map_err(|_| HealthError::new(ErrorKind::Transport, 0, ""))?;
        let status = resp.status().as_u16();
        let text = resp.text().await.map_err(|_| HealthError::new(ErrorKind::Transport, 0, ""))?;

        if (200..300).contains(&status) {
            if text.is_empty() {
                return Ok(Json::new());
            }
            return serde_json::from_str::<Value>(&text)
                .ok()
                .and_then(|v| v.as_object().cloned())
                .ok_or_else(|| HealthError::new(ErrorKind::Server, status, "Google Health returned data Aorta couldn't read."));
        }
        let message = serde_json::from_str::<Value>(&text)
            .ok()
            .and_then(|v| v.get("error")?.get("message")?.as_str().map(str::to_string))
            .unwrap_or_default();
        Err(match status {
            401 => HealthError::new(ErrorKind::Unauthorized, 401, ""),
            403 => HealthError::new(ErrorKind::Forbidden, 403, &message),
            429 => HealthError::new(ErrorKind::RateLimited, 429, ""),
            _ if message.contains("DEADLINE_EXCEEDED") => HealthError::new(ErrorKind::TimedOut, status, ""),
            _ => HealthError::new(ErrorKind::Server, status, &summarise(&message)),
        })
    }
}

/// Server messages can be a stack trace: first line, trimmed.
fn summarise(message: &str) -> String {
    let first = message.lines().next().unwrap_or("");
    if first.chars().count() > 150 {
        format!("{}…", first.chars().take(150).collect::<String>())
    } else {
        first.to_string()
    }
}
