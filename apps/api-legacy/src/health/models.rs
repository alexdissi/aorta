//! The shapes every tool reads from. Ported from Lumen's `lib/health/models.ts`.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use super::time::{self, js_round, jsdate, num};

/// One calendar day of aggregated metrics, keyed on the wearer's midnight.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailySummary {
    #[serde(with = "jsdate")]
    pub day: DateTime<Utc>,
    #[serde(with = "num")]
    pub steps: f64,
    #[serde(with = "num")]
    pub distance_meters: f64,
    #[serde(with = "num")]
    pub active_zone_minutes: f64,
    #[serde(with = "num")]
    pub active_energy_kilocalories: f64,
    #[serde(with = "num")]
    pub total_energy_kilocalories: f64,
    #[serde(with = "num::opt")]
    pub resting_heart_rate: Option<f64>,
    #[serde(with = "num::opt")]
    pub minimum_heart_rate: Option<f64>,
    #[serde(with = "num::opt")]
    pub maximum_heart_rate: Option<f64>,
    #[serde(with = "num::opt")]
    pub average_heart_rate: Option<f64>,
    #[serde(with = "num::opt")]
    pub average_oxygen_saturation: Option<f64>,
    #[serde(with = "num::opt")]
    pub heart_rate_variability_milliseconds: Option<f64>,
    #[serde(with = "num::opt")]
    pub respiratory_rate: Option<f64>,
    #[serde(with = "num::opt")]
    pub skin_temperature_celsius: Option<f64>,
    #[serde(with = "num::opt")]
    pub skin_temperature_baseline_celsius: Option<f64>,
    /// Minutes in the fat-burn zone (≈ HR zones 1-3), counted once.
    #[serde(default, with = "num::opt", skip_serializing_if = "Option::is_none")]
    pub moderate_zone_minutes: Option<f64>,
    /// Minutes in cardio + peak (≈ HR zones 4-5), counted once.
    #[serde(default, with = "num::opt", skip_serializing_if = "Option::is_none")]
    pub vigorous_zone_minutes: Option<f64>,
    #[serde(with = "jsdate")]
    pub updated_at: DateTime<Utc>,
}

/// Skin temperature against the wearer's own baseline.
pub fn skin_temperature_deviation(s: &DailySummary) -> Option<f64> {
    Some(s.skin_temperature_celsius? - s.skin_temperature_baseline_celsius?)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SleepStageKind {
    Deep,
    Rem,
    Light,
    Awake,
    Unknown,
}

impl SleepStageKind {
    pub fn key(self) -> &'static str {
        match self {
            Self::Deep => "deep",
            Self::Rem => "rem",
            Self::Light => "light",
            Self::Awake => "awake",
            Self::Unknown => "unknown",
        }
    }
}

/// Deepest first, as stacked in the sleep chart.
pub const SLEEP_STAGE_ORDER: [SleepStageKind; 4] =
    [SleepStageKind::Deep, SleepStageKind::Rem, SleepStageKind::Light, SleepStageKind::Awake];

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SleepStage {
    #[serde(with = "jsdate")]
    pub start_date: DateTime<Utc>,
    #[serde(with = "jsdate")]
    pub end_date: DateTime<Utc>,
    pub kind: SleepStageKind,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SleepSession {
    pub identifier: String,
    #[serde(with = "jsdate")]
    pub start_date: DateTime<Utc>,
    #[serde(with = "jsdate")]
    pub end_date: DateTime<Utc>,
    #[serde(with = "num")]
    pub minutes_asleep: f64,
    #[serde(with = "num")]
    pub minutes_awake: f64,
    pub stages: Vec<SleepStage>,
}

/// The day a night belongs to: the morning you woke up.
pub fn night_day(s: &SleepSession) -> DateTime<Utc> {
    time::start_of_day(s.end_date)
}

fn millis(a: DateTime<Utc>, b: DateTime<Utc>) -> f64 {
    (b - a).num_milliseconds() as f64
}

pub fn time_in_bed(s: &SleepSession) -> f64 {
    millis(s.start_date, s.end_date) / 1000.0
}

pub fn sleep_efficiency(s: &SleepSession) -> f64 {
    let bed = time_in_bed(s);
    if bed <= 0.0 {
        return 0.0;
    }
    ((s.minutes_asleep * 60.0) / bed).min(1.0)
}

pub fn stage_minutes(s: &SleepSession, kind: SleepStageKind) -> f64 {
    s.stages
        .iter()
        .filter(|st| st.kind == kind)
        .map(|st| (millis(st.start_date, st.end_date) / 60_000.0).trunc())
        .sum()
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeartRateZones {
    #[serde(with = "num")]
    pub light: f64,
    #[serde(with = "num")]
    pub moderate: f64,
    #[serde(with = "num")]
    pub vigorous: f64,
    #[serde(with = "num")]
    pub peak: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeartRateSample {
    #[serde(with = "jsdate")]
    pub timestamp: DateTime<Utc>,
    #[serde(with = "num")]
    pub beats_per_minute: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Workout {
    pub identifier: String,
    #[serde(with = "jsdate")]
    pub start_date: DateTime<Utc>,
    #[serde(with = "jsdate")]
    pub end_date: DateTime<Utc>,
    pub activity_type: Option<String>,
    pub display_name: Option<String>,
    #[serde(with = "num::opt")]
    pub active_seconds: Option<f64>,
    #[serde(with = "num::opt")]
    pub distance_meters: Option<f64>,
    #[serde(with = "num::opt")]
    pub kilocalories: Option<f64>,
    #[serde(with = "num::opt")]
    pub steps: Option<f64>,
    #[serde(with = "num::opt")]
    pub average_heart_rate: Option<f64>,
    #[serde(with = "num::opt")]
    pub maximum_heart_rate: Option<f64>,
    pub zones: Option<HeartRateZones>,
    #[serde(default)]
    pub heart_rate: Vec<HeartRateSample>,
}

pub fn workout_minutes(w: &Workout) -> f64 {
    js_round(millis(w.start_date, w.end_date) / 60_000.0)
}

/// Google's own localised label beats prettifying the enum.
pub fn workout_title(w: &Workout) -> String {
    if let Some(name) = &w.display_name {
        return name.clone();
    }
    let Some(kind) = &w.activity_type else { return "Workout".into() };
    let words = kind.to_lowercase().replace('_', " ").trim().to_string();
    let mut chars = words.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => String::new(),
    }
}

/// `5:12 /km`, or `None` without a usable distance.
pub fn workout_pace(w: &Workout) -> Option<String> {
    let minutes = workout_minutes(w);
    let distance = w.distance_meters.filter(|d| *d >= 100.0)?;
    if minutes <= 0.0 {
        return None;
    }
    let spk = (minutes * 60.0) / (distance / 1000.0);
    let m = (spk / 60.0).floor();
    let s = js_round(spk % 60.0);
    Some(format!("{}:{:02} /km", m as i64, s as i64))
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairedDevice {
    pub identifier: String,
    pub display_name: String,
    pub model_name: Option<String>,
    pub device_type: Option<String>,
}

/// A dated reading: daily VO₂ max (ml/kg/min).
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatedValue {
    #[serde(with = "jsdate")]
    pub date: DateTime<Utc>,
    #[serde(with = "num")]
    pub value: f64,
}

/// A body composition reading from a smart scale.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BodySample {
    #[serde(with = "jsdate")]
    pub time: DateTime<Utc>,
    #[serde(default, with = "num::opt")]
    pub weight_kg: Option<f64>,
    #[serde(default, with = "num::opt")]
    pub body_fat_percent: Option<f64>,
}

/// One sync, exactly as it goes over the wire and into the cache.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthSnapshot {
    pub summaries: Vec<DailySummary>,
    pub nights: Vec<SleepSession>,
    #[serde(default)]
    pub workouts: Vec<Workout>,
    pub samples: Vec<HeartRateSample>,
    pub devices: Vec<PairedDevice>,
    pub partial_failures: Vec<String>,
    #[serde(with = "jsdate")]
    pub synced_at: DateTime<Utc>,
    pub demo: bool,
    /// Daily VO₂ max estimates, newest first. Absent from older caches.
    #[serde(default)]
    pub vo2_max: Vec<DatedValue>,
    /// Weight / body-fat readings, newest first.
    #[serde(default)]
    pub body: Vec<BodySample>,
}
