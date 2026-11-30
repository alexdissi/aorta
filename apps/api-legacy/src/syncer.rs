use std::time::Duration;

use chrono::Utc;
use sqlx::PgPool;
use uuid::Uuid;

use crate::google::client::{ErrorKind, HealthError};
use crate::{data, google, health, store};

pub const BACKFILL_DAYS: i64 = 180;
const INCREMENTAL_DAYS: i64 = 10;
const EVERY_MINUTES: i64 = 20;

pub enum Outcome {
    Synced,
    AlreadyRunning,
    GrantLost,
    Failed,
}

pub async fn run(db: &PgPool, user: Uuid, on_change: impl Fn(Uuid)) -> Outcome {
    match data::mark_running(db, user).await {
        Ok(true) => {}
        Ok(false) => return Outcome::AlreadyRunning,
        Err(_) => return Outcome::Failed,
    }
    let backfilled = data::sync_info(db, user).await.ok().flatten().map(|s| s.backfilled).unwrap_or(false);
    let days = if backfilled { INCREMENTAL_DAYS } else { BACKFILL_DAYS };

    let token = match store::valid_access_token(db, user).await {
        Ok(Some(t)) => t,
        Ok(None) => {
            let _ = data::mark_failed(db, user, "Google grant missing or expired.").await;
            on_change(user);
            return Outcome::GrantLost;
        }
        Err(e) => {
            let _ = data::mark_failed(db, user, &e.to_string()).await;
            on_change(user);
            return Outcome::Failed;
        }
    };

    let started = std::time::Instant::now();
    match google::sync::synchronize(&token, days).await {
        Ok(snap) => {
            if let Err(e) = data::store_snapshot(db, user, &snap).await {
                let _ = data::mark_failed(db, user, &e.to_string()).await;
                on_change(user);
                return Outcome::Failed;
            }
            let _ = data::mark_done(db, user, true).await;
            tracing::info!(%user, days, ms = started.elapsed().as_millis() as u64, "synced");
            on_change(user);
            Outcome::Synced
        }
        Err(HealthError { kind: ErrorKind::Unauthorized, message, .. }) => {
            let _ = data::mark_failed(db, user, &message).await;
            let _ = store::forget_google_account(db, user).await;
            on_change(user);
            Outcome::GrantLost
        }
        Err(e) => {
            let _ = data::mark_failed(db, user, &e.message).await;
            on_change(user);
            Outcome::Failed
        }
    }
}

pub async fn seed_demo(db: &PgPool, user: Uuid) -> anyhow::Result<()> {
    let fresh = data::sync_info(db, user)
        .await?
        .and_then(|s| s.last_success_at)
        .is_some_and(|t| health::time::is_same_day(t, Utc::now()));
    if fresh {
        return Ok(());
    }
    sqlx::query("INSERT INTO user_settings (user_id, goal_bedtime) VALUES ($1, '23:00') ON CONFLICT (user_id) DO NOTHING").bind(user).execute(db).await?;
    sqlx::query("DELETE FROM workouts WHERE user_id = $1").bind(user).execute(db).await?;
    let snap = health::sample::generate(BACKFILL_DAYS, Utc::now());
    data::store_snapshot(db, user, &snap).await?;
    data::mark_running(db, user).await?;
    data::mark_done(db, user, true).await?;
    Ok(())
}

pub fn spawn_scheduler(db: PgPool, on_change: impl Fn(Uuid) + Clone + Send + Sync + 'static) {
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(5)).await;
        loop {
            match data::users_due(&db, EVERY_MINUTES).await {
                Ok(users) => {
                    for user in users {
                        let _ = run(&db, user, on_change.clone()).await;
                    }
                }
                Err(e) => tracing::warn!("scheduler: {e:#}"),
            }
            tokio::time::sleep(Duration::from_secs(60)).await;
        }
    });
}
