//! Snapshot cache for the MCP tools: stale-while-revalidate, single-flight.
//!
//! A Google sync is ~20 requests and several seconds. Claude asks several
//! questions in a row, often in parallel, so:
//! - fresh (< 60 s): answered from memory;
//! - stale (< 15 min): answered at once, refreshed in the background;
//! - cold: one sync per user at a time — concurrent calls wait for it
//!   instead of each starting their own. After a restart the last fold in
//!   Postgres stands in for memory.
//! A narrower window is cut from a wider cached one, so `days=7` after
//! `days=30` costs nothing.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use chrono::Utc;
use uuid::Uuid;

use crate::health::models::HealthSnapshot;
use crate::health::time::{add_days, start_of_day};
use crate::store::{self, Session};
use crate::web::{snapshot_for, ApiError, AppState};

const FRESH: Duration = Duration::from_secs(60);
const STALE_OK: Duration = Duration::from_secs(15 * 60);
/// Always fetch at least this much, so most windows are served from one sync.
const MIN_SYNC_DAYS: i64 = 30;

struct Entry {
    at: Instant,
    days: i64,
    snap: Arc<HealthSnapshot>,
    refreshing: bool,
}

#[derive(Default)]
pub struct SnapCache {
    entries: Mutex<HashMap<Uuid, Entry>>,
    locks: Mutex<HashMap<Uuid, Arc<tokio::sync::Mutex<()>>>>,
}

enum Hit {
    Fresh(Arc<HealthSnapshot>),
    Stale(Arc<HealthSnapshot>, bool),
    Miss,
}

impl SnapCache {
    fn lookup(&self, user: Uuid, days: i64) -> Hit {
        let mut map = self.entries.lock().unwrap();
        let Some(e) = map.get_mut(&user).filter(|e| e.days >= days) else { return Hit::Miss };
        let age = e.at.elapsed();
        if age < FRESH {
            Hit::Fresh(e.snap.clone())
        } else if age < STALE_OK {
            let start_refresh = !e.refreshing;
            e.refreshing = true;
            Hit::Stale(e.snap.clone(), start_refresh)
        } else {
            Hit::Miss
        }
    }

    fn put(&self, user: Uuid, days: i64, snap: HealthSnapshot, age: Duration) -> Arc<HealthSnapshot> {
        let snap = Arc::new(snap);
        let at = Instant::now().checked_sub(age).unwrap_or_else(Instant::now);
        self.entries.lock().unwrap().insert(user, Entry { at, days, snap: snap.clone(), refreshing: false });
        snap
    }

    fn lock_for(&self, user: Uuid) -> Arc<tokio::sync::Mutex<()>> {
        self.locks.lock().unwrap().entry(user).or_default().clone()
    }

    /// Drop a user's cached data (sign-out, revoked grant).
    pub fn forget(&self, user: Uuid) {
        self.entries.lock().unwrap().remove(&user);
    }
}

/// The snapshot a tool should read, `days` wide.
pub async fn snapshot(state: &AppState, session: &Session, days: i64) -> Result<HealthSnapshot, ApiError> {
    if session.demo {
        return snapshot_for(state, session, days).await;
    }
    let cache = &state.snap_cache;
    let user = session.user_id;

    match cache.lookup(user, days) {
        Hit::Fresh(s) => return Ok(trim(&s, days)),
        Hit::Stale(s, start_refresh) => {
            if start_refresh {
                spawn_refresh(state.clone(), session.clone(), days);
            }
            return Ok(trim(&s, days));
        }
        Hit::Miss => {}
    }

    // Single flight: whoever holds the lock syncs; the rest find its result.
    let lock = cache.lock_for(user);
    let _guard = lock.lock().await;
    if let Hit::Fresh(s) | Hit::Stale(s, _) = cache.lookup(user, days) {
        return Ok(trim(&s, days));
    }

    // Cold start: the last fold in Postgres, if recent and wide enough.
    if let Ok(Some((stored_days, payload))) = store::read_cached_snapshot(&state.db, user).await {
        if let Ok(snap) = serde_json::from_value::<HealthSnapshot>(payload) {
            let age = (Utc::now() - snap.synced_at).to_std().unwrap_or(Duration::MAX);
            if stored_days as i64 >= days && age < STALE_OK {
                let snap = cache.put(user, stored_days as i64, snap, age);
                if age >= FRESH {
                    cache.entries.lock().unwrap().get_mut(&user).map(|e| e.refreshing = true);
                    spawn_refresh(state.clone(), session.clone(), stored_days as i64);
                }
                return Ok(trim(&snap, days));
            }
        }
    }

    let width = days.max(MIN_SYNC_DAYS);
    let fresh = snapshot_for(state, session, width).await?;
    let snap = cache.put(user, width, fresh, Duration::ZERO);
    Ok(trim(&snap, days))
}

fn spawn_refresh(state: AppState, session: Session, days: i64) {
    tokio::spawn(async move {
        let width = days.max(MIN_SYNC_DAYS);
        let lock = state.snap_cache.lock_for(session.user_id);
        let _guard = lock.lock().await;
        match snapshot_for(&state, &session, width).await {
            Ok(s) => {
                state.snap_cache.put(session.user_id, width, s, Duration::ZERO);
            }
            Err(e) => {
                tracing::warn!("background refresh failed: {}", e.1);
                if let Some(entry) = state.snap_cache.entries.lock().unwrap().get_mut(&session.user_id) {
                    entry.refreshing = false;
                }
            }
        }
    });
}

/// The same snapshot narrowed to `days`, as a `days`-wide sync would fold it.
fn trim(s: &HealthSnapshot, days: i64) -> HealthSnapshot {
    let start = add_days(start_of_day(Utc::now()), -(days - 1));
    HealthSnapshot {
        summaries: s.summaries.iter().filter(|d| d.day >= start).cloned().collect(),
        nights: s.nights.iter().filter(|n| n.end_date >= start).cloned().collect(),
        workouts: s.workouts.iter().filter(|w| w.start_date >= start).cloned().collect(),
        samples: s.samples.clone(),
        devices: s.devices.clone(),
        partial_failures: s.partial_failures.clone(),
        synced_at: s.synced_at,
        demo: s.demo,
        vo2_max: s.vo2_max.iter().filter(|v| v.date >= start).cloned().collect(),
        body: s.body.iter().filter(|b| b.time >= start).cloned().collect(),
    }
}
