use chrono::{DateTime, Utc};
use serde_json::Value;
use sqlx::{PgPool, Postgres, QueryBuilder, Row};
use uuid::Uuid;

use crate::health::models::{
    night_day, BodySample, DailySummary, DatedValue, HealthSnapshot, HeartRateSample, HeartRateZones, PairedDevice, SleepSession, SleepStage, Workout,
};
use crate::health::time::{local_date, midnight};

pub struct History {
    pub summaries: Vec<DailySummary>,
    pub nights: Vec<SleepSession>,
    pub workouts: Vec<Workout>,
    pub vo2: Vec<DatedValue>,
    pub body: Vec<BodySample>,
    pub samples: Vec<HeartRateSample>,
    pub devices: Vec<PairedDevice>,
}

#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncInfo {
    pub status: String,
    pub backfilled: bool,
    pub last_success_at: Option<DateTime<Utc>>,
    pub last_attempt_at: Option<DateTime<Utc>>,
    pub last_error: Option<String>,
    pub partial_failures: Vec<String>,
    pub revision: i64,
}

pub async fn store_snapshot(db: &PgPool, user: Uuid, snap: &HealthSnapshot) -> anyhow::Result<()> {
    let mut tx = db.begin().await?;

    for chunk in snap.summaries.chunks(200) {
        let mut q: QueryBuilder<Postgres> = QueryBuilder::new(
            "INSERT INTO daily_metrics (user_id, day, day_start, steps, distance_m, zone_minutes, moderate_zone_minutes, vigorous_zone_minutes, \
             active_kcal, total_kcal, resting_hr, min_hr, max_hr, avg_hr, spo2, hrv_ms, respiratory_rate, skin_temp_c, skin_temp_baseline_c, source_updated_at) ",
        );
        q.push_values(chunk, |mut b, d| {
            b.push_bind(user)
                .push_bind(local_date(d.day))
                .push_bind(d.day)
                .push_bind(d.steps)
                .push_bind(d.distance_meters)
                .push_bind(d.active_zone_minutes)
                .push_bind(d.moderate_zone_minutes)
                .push_bind(d.vigorous_zone_minutes)
                .push_bind(d.active_energy_kilocalories)
                .push_bind(d.total_energy_kilocalories)
                .push_bind(d.resting_heart_rate)
                .push_bind(d.minimum_heart_rate)
                .push_bind(d.maximum_heart_rate)
                .push_bind(d.average_heart_rate)
                .push_bind(d.average_oxygen_saturation)
                .push_bind(d.heart_rate_variability_milliseconds)
                .push_bind(d.respiratory_rate)
                .push_bind(d.skin_temperature_celsius)
                .push_bind(d.skin_temperature_baseline_celsius)
                .push_bind(d.updated_at);
        });
        q.push(
            " ON CONFLICT (user_id, day) DO UPDATE SET day_start = excluded.day_start, steps = excluded.steps, distance_m = excluded.distance_m, \
             zone_minutes = excluded.zone_minutes, moderate_zone_minutes = coalesce(excluded.moderate_zone_minutes, daily_metrics.moderate_zone_minutes), \
             vigorous_zone_minutes = coalesce(excluded.vigorous_zone_minutes, daily_metrics.vigorous_zone_minutes), active_kcal = excluded.active_kcal, \
             total_kcal = excluded.total_kcal, resting_hr = coalesce(excluded.resting_hr, daily_metrics.resting_hr), \
             min_hr = coalesce(excluded.min_hr, daily_metrics.min_hr), max_hr = coalesce(excluded.max_hr, daily_metrics.max_hr), \
             avg_hr = coalesce(excluded.avg_hr, daily_metrics.avg_hr), spo2 = coalesce(excluded.spo2, daily_metrics.spo2), \
             hrv_ms = coalesce(excluded.hrv_ms, daily_metrics.hrv_ms), respiratory_rate = coalesce(excluded.respiratory_rate, daily_metrics.respiratory_rate), \
             skin_temp_c = coalesce(excluded.skin_temp_c, daily_metrics.skin_temp_c), \
             skin_temp_baseline_c = coalesce(excluded.skin_temp_baseline_c, daily_metrics.skin_temp_baseline_c), \
             source_updated_at = excluded.source_updated_at, stored_at = now()",
        );
        q.build().execute(&mut *tx).await?;
    }

    for chunk in snap.nights.chunks(200) {
        let mut q: QueryBuilder<Postgres> =
            QueryBuilder::new("INSERT INTO sleep_sessions (user_id, source_id, wake_day, start_at, end_at, minutes_asleep, minutes_awake, stages) ");
        q.push_values(chunk, |mut b, n| {
            b.push_bind(user)
                .push_bind(&n.identifier)
                .push_bind(local_date(night_day(n)))
                .push_bind(n.start_date)
                .push_bind(n.end_date)
                .push_bind(n.minutes_asleep)
                .push_bind(n.minutes_awake)
                .push_bind(serde_json::to_value(&n.stages).unwrap_or(Value::Array(vec![])));
        });
        q.push(
            " ON CONFLICT (user_id, source_id) DO UPDATE SET wake_day = excluded.wake_day, start_at = excluded.start_at, end_at = excluded.end_at, \
             minutes_asleep = excluded.minutes_asleep, minutes_awake = excluded.minutes_awake, stages = excluded.stages, stored_at = now()",
        );
        q.build().execute(&mut *tx).await?;
    }

    for chunk in snap.workouts.chunks(200) {
        let mut q: QueryBuilder<Postgres> = QueryBuilder::new(
            "INSERT INTO workouts (user_id, source_id, start_at, end_at, activity_type, display_name, active_seconds, distance_m, kcal, steps, avg_hr, max_hr, zones) ",
        );
        q.push_values(chunk, |mut b, w| {
            b.push_bind(user)
                .push_bind(&w.identifier)
                .push_bind(w.start_date)
                .push_bind(w.end_date)
                .push_bind(&w.activity_type)
                .push_bind(&w.display_name)
                .push_bind(w.active_seconds)
                .push_bind(w.distance_meters)
                .push_bind(w.kilocalories)
                .push_bind(w.steps)
                .push_bind(w.average_heart_rate)
                .push_bind(w.maximum_heart_rate)
                .push_bind(w.zones.as_ref().and_then(|z| serde_json::to_value(z).ok()));
        });
        q.push(
            " ON CONFLICT (user_id, source_id) DO UPDATE SET start_at = excluded.start_at, end_at = excluded.end_at, activity_type = excluded.activity_type, \
             display_name = excluded.display_name, active_seconds = excluded.active_seconds, distance_m = excluded.distance_m, kcal = excluded.kcal, \
             steps = excluded.steps, avg_hr = excluded.avg_hr, max_hr = excluded.max_hr, zones = excluded.zones, stored_at = now()",
        );
        q.build().execute(&mut *tx).await?;
    }

    let mut vo2: Vec<&DatedValue> = snap.vo2_max.iter().collect();
    vo2.sort_by_key(|v| std::cmp::Reverse(v.date));
    vo2.dedup_by_key(|v| local_date(v.date));
    for chunk in vo2.chunks(200) {
        let mut q: QueryBuilder<Postgres> = QueryBuilder::new("INSERT INTO vo2_max (user_id, day, at, value) ");
        q.push_values(chunk, |mut b, v| {
            b.push_bind(user).push_bind(local_date(v.date)).push_bind(v.date).push_bind(v.value);
        });
        q.push(" ON CONFLICT (user_id, day) DO UPDATE SET at = excluded.at, value = excluded.value");
        q.build().execute(&mut *tx).await?;
    }

    let mut body: Vec<&BodySample> = snap.body.iter().collect();
    body.sort_by_key(|b| b.time);
    body.dedup_by_key(|b| b.time);
    for chunk in body.chunks(200) {
        let mut q: QueryBuilder<Postgres> = QueryBuilder::new("INSERT INTO body_measurements (user_id, at, weight_kg, body_fat_percent) ");
        q.push_values(chunk, |mut b, s| {
            b.push_bind(user).push_bind(s.time).push_bind(s.weight_kg).push_bind(s.body_fat_percent);
        });
        q.push(
            " ON CONFLICT (user_id, at) DO UPDATE SET weight_kg = coalesce(excluded.weight_kg, body_measurements.weight_kg), \
             body_fat_percent = coalesce(excluded.body_fat_percent, body_measurements.body_fat_percent)",
        );
        q.build().execute(&mut *tx).await?;
    }

    sqlx::query(
        "INSERT INTO sync_state (user_id, today_samples, devices, partial_failures, revision) VALUES ($1, $2, $3, $4, 1) \
         ON CONFLICT (user_id) DO UPDATE SET today_samples = excluded.today_samples, devices = excluded.devices, \
         partial_failures = excluded.partial_failures, revision = sync_state.revision + 1",
    )
    .bind(user)
    .bind(serde_json::to_value(&snap.samples)?)
    .bind(serde_json::to_value(&snap.devices)?)
    .bind(&snap.partial_failures)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn load(db: &PgPool, user: Uuid, since: DateTime<Utc>) -> anyhow::Result<History> {
    let since_day = local_date(since);
    let (days, nights, workouts, vo2, body, state) = tokio::try_join!(
        sqlx::query("SELECT * FROM daily_metrics WHERE user_id = $1 AND day >= $2 ORDER BY day").bind(user).bind(since_day).fetch_all(db),
        sqlx::query("SELECT * FROM sleep_sessions WHERE user_id = $1 AND wake_day >= $2 ORDER BY end_at").bind(user).bind(since_day).fetch_all(db),
        sqlx::query("SELECT * FROM workouts WHERE user_id = $1 AND start_at >= $2 ORDER BY start_at DESC").bind(user).bind(since).fetch_all(db),
        sqlx::query("SELECT at, value FROM vo2_max WHERE user_id = $1 AND day >= $2 ORDER BY at DESC").bind(user).bind(since_day).fetch_all(db),
        sqlx::query("SELECT at, weight_kg, body_fat_percent FROM body_measurements WHERE user_id = $1 ORDER BY at DESC LIMIT 400")
            .bind(user)
            .fetch_all(db),
        sqlx::query("SELECT today_samples, devices FROM sync_state WHERE user_id = $1").bind(user).fetch_optional(db),
    )?;

    let summaries = days
        .iter()
        .map(|r| DailySummary {
            day: midnight(r.get("day")),
            steps: r.get("steps"),
            distance_meters: r.get("distance_m"),
            active_zone_minutes: r.get("zone_minutes"),
            active_energy_kilocalories: r.get("active_kcal"),
            total_energy_kilocalories: r.get("total_kcal"),
            resting_heart_rate: r.get("resting_hr"),
            minimum_heart_rate: r.get("min_hr"),
            maximum_heart_rate: r.get("max_hr"),
            average_heart_rate: r.get("avg_hr"),
            average_oxygen_saturation: r.get("spo2"),
            heart_rate_variability_milliseconds: r.get("hrv_ms"),
            respiratory_rate: r.get("respiratory_rate"),
            skin_temperature_celsius: r.get("skin_temp_c"),
            skin_temperature_baseline_celsius: r.get("skin_temp_baseline_c"),
            moderate_zone_minutes: r.get("moderate_zone_minutes"),
            vigorous_zone_minutes: r.get("vigorous_zone_minutes"),
            updated_at: r.get("source_updated_at"),
        })
        .collect();

    let nights = nights
        .iter()
        .map(|r| SleepSession {
            identifier: r.get("source_id"),
            start_date: r.get("start_at"),
            end_date: r.get("end_at"),
            minutes_asleep: r.get("minutes_asleep"),
            minutes_awake: r.get("minutes_awake"),
            stages: serde_json::from_value::<Vec<SleepStage>>(r.get("stages")).unwrap_or_default(),
        })
        .collect();

    let workouts = workouts
        .iter()
        .map(|r| Workout {
            identifier: r.get("source_id"),
            start_date: r.get("start_at"),
            end_date: r.get("end_at"),
            activity_type: r.get("activity_type"),
            display_name: r.get("display_name"),
            active_seconds: r.get("active_seconds"),
            distance_meters: r.get("distance_m"),
            kilocalories: r.get("kcal"),
            steps: r.get("steps"),
            average_heart_rate: r.get("avg_hr"),
            maximum_heart_rate: r.get("max_hr"),
            zones: r.get::<Option<Value>, _>("zones").and_then(|z| serde_json::from_value::<HeartRateZones>(z).ok()),
            heart_rate: vec![],
        })
        .collect();

    let vo2 = vo2.iter().map(|r| DatedValue { date: r.get("at"), value: r.get("value") }).collect();
    let body = body
        .iter()
        .map(|r| BodySample { time: r.get("at"), weight_kg: r.get("weight_kg"), body_fat_percent: r.get("body_fat_percent") })
        .collect();

    let (samples, devices) = match state {
        Some(s) => (
            serde_json::from_value::<Vec<HeartRateSample>>(s.get("today_samples")).unwrap_or_default(),
            serde_json::from_value::<Vec<PairedDevice>>(s.get("devices")).unwrap_or_default(),
        ),
        None => (vec![], vec![]),
    };

    Ok(History { summaries, nights, workouts, vo2, body, samples, devices })
}

pub async fn sync_info(db: &PgPool, user: Uuid) -> anyhow::Result<Option<SyncInfo>> {
    let row = sqlx::query(
        "SELECT status, backfilled, last_success_at, last_attempt_at, last_error, partial_failures, revision FROM sync_state WHERE user_id = $1",
    )
    .bind(user)
    .fetch_optional(db)
    .await?;
    Ok(row.map(|r| SyncInfo {
        status: r.get("status"),
        backfilled: r.get("backfilled"),
        last_success_at: r.get("last_success_at"),
        last_attempt_at: r.get("last_attempt_at"),
        last_error: r.get("last_error"),
        partial_failures: r.get("partial_failures"),
        revision: r.get("revision"),
    }))
}

pub async fn mark_running(db: &PgPool, user: Uuid) -> anyhow::Result<bool> {
    let r = sqlx::query(
        "INSERT INTO sync_state (user_id, status, last_attempt_at) VALUES ($1, 'running', now()) \
         ON CONFLICT (user_id) DO UPDATE SET status = 'running', last_attempt_at = now() \
         WHERE sync_state.status <> 'running' OR sync_state.last_attempt_at < now() - interval '10 minutes'",
    )
    .bind(user)
    .execute(db)
    .await?;
    Ok(r.rows_affected() > 0)
}

pub async fn mark_done(db: &PgPool, user: Uuid, backfilled: bool) -> anyhow::Result<()> {
    sqlx::query(
        "UPDATE sync_state SET status = 'idle', last_success_at = now(), last_error = NULL, backfilled = backfilled OR $2 WHERE user_id = $1",
    )
    .bind(user)
    .bind(backfilled)
    .execute(db)
    .await?;
    Ok(())
}

pub async fn mark_failed(db: &PgPool, user: Uuid, error: &str) -> anyhow::Result<()> {
    sqlx::query("UPDATE sync_state SET status = 'failed', last_error = $2, revision = revision + 1 WHERE user_id = $1")
        .bind(user)
        .bind(error)
        .execute(db)
        .await?;
    Ok(())
}

pub async fn users_due(db: &PgPool, every_minutes: i64) -> anyhow::Result<Vec<Uuid>> {
    Ok(sqlx::query_scalar(
        "SELECT u.id FROM users u JOIN google_accounts g ON g.user_id = u.id LEFT JOIN sync_state s ON s.user_id = u.id \
         WHERE NOT u.demo AND (s.user_id IS NULL OR s.status <> 'running' OR s.last_attempt_at < now() - interval '10 minutes') \
         AND (s.last_attempt_at IS NULL OR s.last_attempt_at < now() - make_interval(mins => $1::int))",
    )
    .bind(every_minutes as i32)
    .fetch_all(db)
    .await?)
}

pub async fn snapshot(db: &PgPool, session: &crate::store::Session, days: i64) -> anyhow::Result<HealthSnapshot> {
    if session.demo {
        crate::syncer::seed_demo(db, session.user_id).await?;
    }
    let now = Utc::now();
    let since = crate::health::time::add_days(crate::health::time::start_of_day(now), -(days - 1));
    let h = load(db, session.user_id, since).await?;
    let info = sync_info(db, session.user_id).await?;
    let mut summaries = h.summaries;
    summaries.sort_by_key(|s| s.day);
    Ok(HealthSnapshot {
        summaries,
        nights: h.nights,
        workouts: h.workouts,
        samples: h.samples,
        devices: h.devices,
        partial_failures: info.as_ref().map(|i| i.partial_failures.clone()).unwrap_or_default(),
        synced_at: info.and_then(|i| i.last_success_at).unwrap_or(now),
        demo: session.demo,
        vo2_max: h.vo2,
        body: h.body,
    })
}
