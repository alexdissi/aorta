//! Pulls a window of health data from Google and folds it into one snapshot.
//! Ported from Lumen's `lib/google/sync.ts`. Daily totals come from
//! `:dailyRollUp`, never from paging raw points.

use std::collections::BTreeMap;
use std::sync::Mutex;

use chrono::{DateTime, Duration, Utc};
use futures::{stream, StreamExt};

use super::client::{ErrorKind, GoogleHealthClient, HealthError, Window};
use super::dto::*;
use crate::health::models::*;
use crate::health::time::{add_days, js_round, resolve_day, start_of_day};

/// Fire thirty aggregations at once and enough come back 429 that backoff
/// makes it slower than six at a time.
const MAX_CONCURRENT: usize = 6;

struct Ctx<'a> {
    client: &'a GoogleHealthClient,
    window: Window,
    failures: Mutex<Vec<String>>,
}

impl Ctx<'_> {
    /// One declined scope must not blank everything; auth failures are not
    /// partial, they are rethrown.
    async fn optional<T>(&self, label: &str, work: impl std::future::Future<Output = Result<Vec<T>, HealthError>>) -> Result<Vec<T>, HealthError> {
        match work.await {
            Ok(v) => Ok(v),
            Err(e) if e.kind == ErrorKind::Unauthorized => Err(e),
            Err(e) => {
                self.failures.lock().unwrap().push(format!("{label}: {}", e.message));
                Ok(vec![])
            }
        }
    }

    /// Splits the window into chunks the type can aggregate within Google's
    /// deadline, fetched concurrently.
    async fn roll_up<T>(&self, rollup: &RollupType<T>) -> Result<Vec<RollupPoint<T>>, HealthError> {
        let mut chunks = vec![];
        let mut start = self.window.start;
        while start < self.window.end {
            let end = add_days(start, rollup.max_chunk_days).min(self.window.end);
            chunks.push((start, end));
            start = end;
        }
        let pages: Vec<Result<Vec<RollupPoint<T>>, HealthError>> = stream::iter(chunks)
            .map(|(s, e)| self.client.daily_roll_up(rollup, s, e))
            .buffered(MAX_CONCURRENT)
            .collect()
            .await;
        let mut out = vec![];
        for p in pages {
            out.extend(p?);
        }
        Ok(out)
    }
}

pub async fn synchronize(access_token: &str, days: i64) -> Result<HealthSnapshot, HealthError> {
    let client = GoogleHealthClient::new(access_token);
    let now = Utc::now();
    let today = start_of_day(now);
    let window = Window { start: add_days(today, -(days - 1)), end: add_days(today, 1) };
    let today_window = Window { start: today, end: (today + Duration::seconds(60)).max(now) };
    let ctx = Ctx { client: &client, window, failures: Mutex::new(vec![]) };
    let daily_size = days.max(30) as u32;

    let body_pages = (days as u32 / 100) + 1;
    let (
        (steps, distance, zone_minutes, active_energy, total_energy, heart_rate_daily),
        (resting, oxygen, variability, breathing, temperature),
        (nights, workouts),
        (heart_rate_today, steps_today, distance_today, zone_today, devices),
        (daily_vo2, sample_vo2, weights, body_fat),
    ) = tokio::join!(
        async {
            tokio::join!(
                ctx.optional("Steps", ctx.roll_up(&STEPS_ROLLUP)),
                ctx.optional("Distance", ctx.roll_up(&DISTANCE_ROLLUP)),
                ctx.optional("Active Zone Minutes", ctx.roll_up(&AZM_ROLLUP)),
                ctx.optional("Active energy", ctx.roll_up(&ACTIVE_ENERGY_ROLLUP)),
                ctx.optional("Total calories", ctx.roll_up(&TOTAL_CALORIES_ROLLUP)),
                ctx.optional("Heart rate trend", ctx.roll_up(&HEART_RATE_ROLLUP)),
            )
        },
        async {
            tokio::join!(
                ctx.optional("Resting heart rate", client.list(&DAILY_RESTING_HEART_RATE, None, daily_size, 3)),
                ctx.optional("Blood oxygen", client.list(&DAILY_OXYGEN, None, daily_size, 3)),
                ctx.optional("Heart rate variability", client.list(&DAILY_HRV, None, daily_size, 3)),
                ctx.optional("Respiratory rate", client.list(&DAILY_RESPIRATORY_RATE, None, daily_size, 3)),
                ctx.optional("Skin temperature", client.list(&DAILY_SLEEP_TEMPERATURE, None, daily_size, 3)),
            )
        },
        async {
            tokio::join!(
                ctx.optional("Sleep", client.list(&SLEEP, Some(window), 25, (days as u32 / 25) + 2)),
                // No time filter is accepted: paged newest-first, trimmed below.
                ctx.optional("Workouts", client.list(&EXERCISE, None, 50, 4)),
            )
        },
        async {
            tokio::join!(
                // Google answers with empty pages carrying a token, so these page on.
                ctx.optional("Heart rate", client.list(&HEART_RATE, Some(today_window), 10_000, 6)),
                ctx.optional("Today's steps", client.list(&STEPS, Some(today_window), 1_000, 10)),
                ctx.optional("Today's distance", client.list(&DISTANCE, Some(today_window), 1_000, 10)),
                ctx.optional("Today's zone minutes", client.list(&ACTIVE_ZONE_MINUTES, Some(today_window), 1_000, 10)),
                // Decorative, and 403s even with every Health scope: never reported.
                async { client.paired_devices().await.unwrap_or_default() },
            )
        },
        async {
            // Fitness and body composition feed Aorta Age. Many wearers have
            // neither a cardio fitness score nor a smart scale, so a failure
            // here is silent rather than a partial-failure note.
            tokio::join!(
                async { client.list(&DAILY_VO2_MAX, None, daily_size, 3).await.unwrap_or_default() },
                async { client.list(&VO2_MAX, None, 200, 2).await.unwrap_or_default() },
                async { client.list(&WEIGHT, None, 100, body_pages).await.unwrap_or_default() },
                async { client.list(&BODY_FAT, None, 100, body_pages).await.unwrap_or_default() },
            )
        },
    );

    let summaries = fold_summaries(Fold {
        window,
        steps: steps?,
        distance: distance?,
        zone_minutes: zone_minutes?,
        active_energy: active_energy?,
        total_energy: total_energy?,
        heart_rate_daily: heart_rate_daily?,
        resting: resting?,
        oxygen: oxygen?,
        variability: variability?,
        breathing: breathing?,
        temperature: temperature?,
        steps_today: steps_today?,
        distance_today: distance_today?,
        zone_today: zone_today?,
    });

    Ok(HealthSnapshot {
        summaries,
        nights: fold_sleep(nights?),
        workouts: fold_workouts(workouts?, window),
        samples: fold_heart_rate(heart_rate_today?),
        devices,
        partial_failures: ctx.failures.into_inner().unwrap(),
        synced_at: Utc::now(),
        demo: false,
        vo2_max: fold_vo2(daily_vo2, sample_vo2, window),
        body: fold_body(weights, body_fat, window),
    })
}

/// Daily VO₂ max, falling back to raw estimates when there is no daily series.
fn fold_vo2(daily: Vec<DataPoint<TimedValue>>, samples: Vec<DataPoint<TimedValue>>, window: Window) -> Vec<DatedValue> {
    let source = if daily.is_empty() { samples } else { daily };
    let mut by_day: BTreeMap<DateTime<Utc>, (f64, f64)> = BTreeMap::new();
    for p in source.into_iter().filter(|p| p.value.time >= window.start && p.value.time < window.end) {
        let e = by_day.entry(start_of_day(p.value.time)).or_insert((0.0, 0.0));
        e.0 += p.value.value;
        e.1 += 1.0;
    }
    by_day.into_iter().rev().map(|(date, (t, n))| DatedValue { date, value: t / n }).collect()
}

/// Weight and body fat paired by day (scales report both at one weigh-in).
fn fold_body(weights: Vec<DataPoint<TimedValue>>, fat: Vec<DataPoint<TimedValue>>, window: Window) -> Vec<BodySample> {
    let mut by_day: BTreeMap<DateTime<Utc>, BodySample> = BTreeMap::new();
    for p in weights.into_iter().filter(|p| p.value.time >= window.start && p.value.time < window.end) {
        let e = by_day.entry(start_of_day(p.value.time)).or_insert(BodySample { time: p.value.time, weight_kg: None, body_fat_percent: None });
        e.weight_kg = Some(p.value.value);
    }
    for p in fat.into_iter().filter(|p| p.value.time >= window.start && p.value.time < window.end) {
        let e = by_day.entry(start_of_day(p.value.time)).or_insert(BodySample { time: p.value.time, weight_kg: None, body_fat_percent: None });
        e.body_fat_percent = Some(p.value.value);
    }
    by_day.into_values().rev().collect()
}

struct Fold {
    window: Window,
    steps: Vec<RollupPoint<f64>>,
    distance: Vec<RollupPoint<f64>>,
    zone_minutes: Vec<RollupPoint<ZoneSplit>>,
    active_energy: Vec<RollupPoint<f64>>,
    total_energy: Vec<RollupPoint<f64>>,
    heart_rate_daily: Vec<RollupPoint<HeartRateRange>>,
    resting: Vec<DataPoint<DailyValue>>,
    oxygen: Vec<DataPoint<DailyValue>>,
    variability: Vec<DataPoint<DailyValue>>,
    breathing: Vec<DataPoint<DailyValue>>,
    temperature: Vec<DataPoint<DailyValue>>,
    steps_today: Vec<DataPoint<IntervalCount>>,
    distance_today: Vec<DataPoint<IntervalCount>>,
    zone_today: Vec<DataPoint<IntervalCount>>,
}

#[derive(Default)]
struct Acc {
    steps: Option<f64>,
    distance: Option<f64>,
    zone: Option<f64>,
    active_energy: Option<f64>,
    total_energy: Option<f64>,
    resting: Option<f64>,
    min_hr: Option<f64>,
    max_hr: Option<f64>,
    avg_hr: Option<f64>,
    spo2: Option<f64>,
    hrv: Option<f64>,
    resp: Option<f64>,
    skin: Option<f64>,
    skin_base: Option<f64>,
    moderate: Option<f64>,
    vigorous: Option<f64>,
}

fn round(v: Option<f64>) -> Option<f64> {
    v.map(js_round)
}

fn fold_summaries(i: Fold) -> Vec<DailySummary> {
    let mut acc: BTreeMap<DateTime<Utc>, Acc> = BTreeMap::new();
    let key = |t: DateTime<Utc>| start_of_day(t);
    // Daily summaries arrive newest-first and unbounded: keep the window's.
    let windowed = |p: &DataPoint<DailyValue>| -> Option<DateTime<Utc>> {
        let d = resolve_day(p.value.date);
        (d >= i.window.start && d < i.window.end).then_some(d)
    };

    for p in &i.steps {
        acc.entry(key(p.start)).or_default().steps = Some(p.value.unwrap_or(0.0));
    }
    for p in &i.distance {
        acc.entry(key(p.start)).or_default().distance = Some(p.value.unwrap_or(0.0));
    }
    for p in &i.zone_minutes {
        let e = acc.entry(key(p.start)).or_default();
        let split = p.value.clone().unwrap_or(ZoneSplit { fat_burn: 0.0, vigorous: 0.0 });
        e.zone = Some(split.azm());
        e.moderate = Some(split.fat_burn);
        e.vigorous = Some(split.vigorous);
    }
    for p in &i.active_energy {
        acc.entry(key(p.start)).or_default().active_energy = Some(p.value.unwrap_or(0.0));
    }
    for p in &i.total_energy {
        acc.entry(key(p.start)).or_default().total_energy = Some(p.value.unwrap_or(0.0));
    }
    for p in &i.heart_rate_daily {
        let Some(v) = &p.value else { continue };
        let e = acc.entry(key(p.start)).or_default();
        e.avg_hr = round(v.average);
        e.min_hr = round(v.minimum);
        e.max_hr = round(v.maximum);
    }
    for p in &i.resting {
        if let Some(k) = windowed(p) {
            acc.entry(k).or_default().resting = round(p.value.value);
        }
    }
    for p in &i.oxygen {
        if let Some(k) = windowed(p) {
            acc.entry(k).or_default().spo2 = p.value.value;
        }
    }
    for p in &i.variability {
        if let Some(k) = windowed(p) {
            acc.entry(k).or_default().hrv = p.value.value;
        }
    }
    for p in &i.breathing {
        if let Some(k) = windowed(p) {
            acc.entry(k).or_default().resp = p.value.value;
        }
    }
    for p in &i.temperature {
        if let Some(k) = windowed(p) {
            let e = acc.entry(k).or_default();
            e.skin = p.value.value;
            e.skin_base = p.value.baseline;
        }
    }

    // Roll-ups lag on the day in progress; raw points can only correct upward.
    let now = Utc::now();
    let sum = |pts: &[DataPoint<IntervalCount>]| pts.iter().map(|p| p.value.value).sum::<f64>();
    let today = acc.entry(start_of_day(now)).or_default();
    today.steps = Some(today.steps.unwrap_or(0.0).max(sum(&i.steps_today)));
    today.distance = Some(today.distance.unwrap_or(0.0).max(sum(&i.distance_today)));
    today.zone = Some(today.zone.unwrap_or(0.0).max(sum(&i.zone_today)));

    acc.into_iter()
        .rev()
        .map(|(day, a)| DailySummary {
            day,
            steps: a.steps.unwrap_or(0.0),
            distance_meters: a.distance.unwrap_or(0.0),
            active_zone_minutes: a.zone.unwrap_or(0.0),
            active_energy_kilocalories: a.active_energy.unwrap_or(0.0),
            total_energy_kilocalories: a.total_energy.unwrap_or(0.0),
            resting_heart_rate: a.resting,
            minimum_heart_rate: a.min_hr,
            maximum_heart_rate: a.max_hr,
            average_heart_rate: a.avg_hr,
            average_oxygen_saturation: a.spo2,
            heart_rate_variability_milliseconds: a.hrv,
            respiratory_rate: a.resp,
            skin_temperature_celsius: a.skin,
            skin_temperature_baseline_celsius: a.skin_base,
            moderate_zone_minutes: a.moderate,
            vigorous_zone_minutes: a.vigorous,
            updated_at: now,
        })
        .collect()
}

fn stage_kind(api: &str) -> SleepStageKind {
    match api {
        "DEEP" => SleepStageKind::Deep,
        "REM" => SleepStageKind::Rem,
        "LIGHT" | "ASLEEP" => SleepStageKind::Light,
        "AWAKE" | "RESTLESS" => SleepStageKind::Awake,
        _ => SleepStageKind::Unknown,
    }
}

fn fold_sleep(points: Vec<DataPoint<SleepValue>>) -> Vec<SleepSession> {
    let mut sessions: Vec<SleepSession> = points
        .into_iter()
        .map(|p| {
            let v = p.value;
            let stages: Vec<SleepStage> =
                v.stages.iter().map(|s| SleepStage { start_date: s.start, end_date: s.end, kind: stage_kind(&s.kind) }).collect();
            let minutes_in = |m: &dyn Fn(SleepStageKind) -> bool| {
                (stages.iter().filter(|s| m(s.kind)).map(|s| (s.end_date - s.start_date).num_milliseconds()).sum::<i64>() as f64
                    / 60_000.0)
                    .trunc()
            };
            let asleep = v.minutes_asleep.unwrap_or_else(|| minutes_in(&|k| k != SleepStageKind::Awake));
            let awake = v.minutes_awake.unwrap_or_else(|| minutes_in(&|k| k == SleepStageKind::Awake));
            SleepSession {
                identifier: p.name.unwrap_or_else(|| format!("sleep-{}", v.interval.start.timestamp())),
                start_date: v.interval.start,
                end_date: v.interval.end,
                minutes_asleep: asleep,
                minutes_awake: awake,
                stages,
            }
        })
        .collect();
    sessions.sort_by(|a, b| b.end_date.cmp(&a.end_date));
    sessions
}

fn fold_workouts(points: Vec<DataPoint<ExerciseValue>>, window: Window) -> Vec<Workout> {
    let mut out: Vec<Workout> = points
        .into_iter()
        .map(|p| {
            let v = p.value;
            Workout {
                identifier: p.name.unwrap_or_else(|| format!("exercise-{}", v.interval.start.timestamp())),
                start_date: v.interval.start,
                end_date: v.interval.end,
                activity_type: v.activity_type,
                display_name: v.display_name,
                active_seconds: v.active_seconds,
                distance_meters: v.distance_meters,
                kilocalories: v.kilocalories,
                steps: v.steps,
                average_heart_rate: v.average_heart_rate,
                maximum_heart_rate: v.maximum_heart_rate,
                zones: v.zones,
                heart_rate: vec![],
            }
        })
        .filter(|w| w.start_date >= window.start && w.start_date < window.end)
        .collect();
    out.sort_by(|a, b| b.start_date.cmp(&a.start_date));
    out
}

/// One session's intraday heart rate, folded per minute.
pub async fn workout_heart_rate(access_token: &str, start: DateTime<Utc>, end: DateTime<Utc>) -> Result<Vec<HeartRateSample>, HealthError> {
    let client = GoogleHealthClient::new(access_token);
    let points = client.list(&HEART_RATE, Some(Window { start, end }), 10_000, 1).await?;
    Ok(fold_heart_rate(points))
}

/// Google samples every ~6 s; one row per minute is all anything reads.
fn fold_heart_rate(points: Vec<DataPoint<SampledValue>>) -> Vec<HeartRateSample> {
    let mut per_minute: BTreeMap<i64, (f64, f64)> = BTreeMap::new();
    for p in points {
        let minute = p.value.time.timestamp_millis().div_euclid(60_000) * 60_000;
        let b = per_minute.entry(minute).or_insert((0.0, 0.0));
        b.0 += p.value.value;
        b.1 += 1.0;
    }
    per_minute
        .into_iter()
        .filter_map(|(m, (total, count))| {
            Some(HeartRateSample { timestamp: DateTime::from_timestamp_millis(m)?, beats_per_minute: js_round(total / count) })
        })
        .collect()
}
