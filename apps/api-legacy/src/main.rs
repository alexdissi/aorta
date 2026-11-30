mod config;
mod crypto;
mod dashboard;
mod data;
#[allow(dead_code)]
mod google;
#[allow(dead_code)]
mod health;
mod mcp;
mod oauth;
mod settings;
mod store;
mod syncer;
mod web;

use std::time::Duration;

use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    if std::env::args().nth(1).as_deref() == Some("health") {
        let port = std::env::var("BIND").ok().and_then(|b| b.rsplit(':').next().map(str::to_string)).unwrap_or_else(|| "8080".into());
        let ok = reqwest::Client::new()
            .get(format!("http://127.0.0.1:{port}/healthz"))
            .timeout(Duration::from_secs(3))
            .send()
            .await
            .map(|r| r.status().is_success())
            .unwrap_or(false);
        std::process::exit(if ok { 0 } else { 1 });
    }

    tracing_subscriber::fmt().with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "aorta=info,warn".into())).init();
    let cfg = config::load()?;

    let db = PgPoolOptions::new().max_connections(10).acquire_timeout(Duration::from_secs(10)).connect(&cfg.database_url).await?;
    sqlx::migrate!("./migrations").run(&db).await?;

    if !cfg.oauth_configured() {
        tracing::warn!("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not set: Google sign-in is disabled.");
    }
    let static_dir = std::env::var("STATIC_DIR").unwrap_or_else(|_| "../web/dist".into());
    let landing_dir = std::env::var("LANDING_DIR").unwrap_or_else(|_| "../landing/dist".into());
    tracing::info!("Aorta listening on {} — public URL {} — zone {} — static {}", cfg.bind, cfg.app_url, cfg.tz.name(), static_dir);

    let listener = tokio::net::TcpListener::bind(&cfg.bind).await?;
    axum::serve(listener, web::router(web::AppState::new(db), &static_dir, &landing_dir)).with_graceful_shutdown(shutdown()).await?;
    Ok(())
}

async fn shutdown() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let term = async {
        if let Ok(mut s) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            s.recv().await;
        }
    };
    #[cfg(not(unix))]
    let term = std::future::pending::<()>();
    tokio::select! { _ = ctrl_c => {}, _ = term => {} }
}
