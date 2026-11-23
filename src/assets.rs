//! The setup page and brand assets, embedded in the binary.

use axum::http::{header, HeaderValue};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;

use crate::web::AppState;

const INDEX: &str = include_str!("../static/index.html");

macro_rules! asset {
    ($file:literal, $mime:literal) => {
        get(|| async {
            (
                [
                    (header::CONTENT_TYPE, HeaderValue::from_static($mime)),
                    (header::CACHE_CONTROL, HeaderValue::from_static("public, max-age=86400")),
                ],
                include_bytes!(concat!("../static/", $file)).as_slice(),
            )
        })
    };
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/favicon.ico", asset!("favicon.ico", "image/x-icon"))
        .route("/favicon.svg", asset!("favicon.svg", "image/svg+xml"))
        .route("/icon.svg", asset!("icon.svg", "image/svg+xml"))
        .route("/mark.svg", asset!("mark.svg", "image/svg+xml"))
        .route("/icon.png", asset!("icon.png", "image/png"))
        .route("/icon-512.png", asset!("icon-512.png", "image/png"))
        .route("/icon-96.png", asset!("icon-96.png", "image/png"))
        .route("/robots.txt", asset!("robots.txt", "text/plain; charset=utf-8"))
        .route("/apple-touch-icon.png", asset!("apple-touch-icon.png", "image/png"))
        .route("/site.webmanifest", asset!("site.webmanifest", "application/manifest+json"))
}

pub async fn index() -> Response {
    (
        [
            (header::CONTENT_TYPE, HeaderValue::from_static("text/html; charset=utf-8")),
            (header::CACHE_CONTROL, HeaderValue::from_static("no-cache")),
            (header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY")),
            (header::REFERRER_POLICY, HeaderValue::from_static("no-referrer")),
            (
                header::CONTENT_SECURITY_POLICY,
                HeaderValue::from_static(
                    "default-src 'self'; img-src 'self' https://*.googleusercontent.com data:; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
                ),
            ),
        ],
        INDEX,
    )
        .into_response()
}
