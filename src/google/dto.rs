//! Decoders for the Google Health API's JSON, ported from Lumen's `dto.ts`.
//!
//! Every number goes through `num` (protobuf int64 arrives as a string), and
//! every list is decoded leniently: one malformed point never loses a page.

use chrono::{DateTime, NaiveDate, NaiveTime, Utc};
use serde_json::{json, Map, Value};

use crate::health::time::{from_local, local};

pub type Json = Map<String, Value>;

pub fn num(v: Option<&Value>) -> Option<f64> {
    match v? {
        Value::Number(n) => n.as_f64().filter(|f| f.is_finite()),
        Value::String(s) if !s.trim().is_empty() => s.trim().parse::<f64>().ok().filter(|f| f.is_finite()),
        _ => None,
    }
}

fn obj(v: Option<&Value>) -> Option<&Json> {
    v?.as_object()
}

fn date(v: Option<&Value>) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(v?.as_str()?).ok().map(|d| d.with_timezone(&Utc))
}

fn array(v: Option<&Value>) -> &[Value] {
    v.and_then(|v| v.as_array()).map(|a| a.as_slice()).unwrap_or(&[])
}

fn string(v: Option<&Value>) -> Option<String> {
    v?.as_str().map(str::to_string)
}

/// kebab path → lowerCamel JSON union key.
pub fn json_key(path: &str) -> String {
    path.split('-')
        .enumerate()
        .map(|(i, part)| {
            if i == 0 {
                part.to_string()
            } else {
                let mut c = part.chars();
                c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
            }
        })
        .collect()
}

pub fn filter_field(path: &str) -> String {
    path.replace('-', "_")
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum TimeFilter {
    Interval,
    CivilInterval,
    Sample,
    SessionEnd,
    Unsupported,
}

#[derive(Clone, Copy, Debug)]
pub struct Interval {
    pub start: DateTime<Utc>,
    pub end: DateTime<Utc>,
}

fn interval(v: Option<&Value>) -> Option<Interval> {
    let o = obj(v)?;
    Some(Interval { start: date(o.get("startTime"))?, end: date(o.get("endTime"))? })
}

#[derive(Clone, Copy, Debug)]
pub struct CalendarDate {
    pub year: i32,
    pub month: u32,
    pub day: u32,
}

fn calendar_date(v: Option<&Value>) -> Option<CalendarDate> {
    let o = obj(v)?;
    Some(CalendarDate {
        year: num(o.get("year")).unwrap_or(1970.0) as i32,
        month: num(o.get("month")).unwrap_or(1.0) as u32,
        day: num(o.get("day")).unwrap_or(1.0) as u32,
    })
}

/// Resolved at the wearer's midnight; a day is a local concept.
pub fn resolve_calendar_date(d: CalendarDate) -> DateTime<Utc> {
    let date = NaiveDate::from_ymd_opt(d.year, d.month.max(1), d.day.max(1)).unwrap_or_default();
    from_local(date.and_hms_opt(0, 0, 0).unwrap())
}

fn civil_date_time(v: Option<&Value>) -> Option<DateTime<Utc>> {
    let o = obj(v)?;
    let d = calendar_date(o.get("date"))?;
    let t = obj(o.get("time"));
    let h = t.and_then(|t| num(t.get("hours"))).unwrap_or(0.0) as u32;
    let m = t.and_then(|t| num(t.get("minutes"))).unwrap_or(0.0) as u32;
    let date = NaiveDate::from_ymd_opt(d.year, d.month.max(1), d.day.max(1))?;
    Some(from_local(date.and_time(NaiveTime::from_hms_opt(h.min(23), m.min(59), 0)?)))
}

pub fn civil_json(t: DateTime<Utc>) -> Value {
    let l = local(t);
    use chrono::Datelike;
    json!({ "date": { "year": l.year(), "month": l.month(), "day": l.day() }, "time": { "hours": 0, "minutes": 0 } })
}

#[derive(Clone, Debug)]
pub struct DataPoint<T> {
    pub name: Option<String>,
    pub value: T,
}

pub struct PayloadType<T> {
    pub path: &'static str,
    pub time_filter: TimeFilter,
    pub decode: fn(&Json) -> Option<T>,
}

pub struct RollupType<T> {
    pub path: &'static str,
    pub max_chunk_days: i64,
    pub decode: fn(&Json) -> Option<T>,
}

pub fn decode_page<T>(p: &PayloadType<T>, body: &Json) -> (Vec<DataPoint<T>>, Option<String>) {
    let key = json_key(p.path);
    let points = array(body.get("dataPoints"))
        .iter()
        .filter_map(|raw| {
            let raw = raw.as_object()?;
            let union = raw.get(&key)?.as_object()?;
            let value = (p.decode)(union)?;
            Some(DataPoint { name: string(raw.get("name")), value })
        })
        .collect();
    let next = body.get("nextPageToken").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(str::to_string);
    (points, next)
}

#[derive(Clone, Debug)]
pub struct RollupPoint<T> {
    pub start: DateTime<Utc>,
    pub value: Option<T>,
}

pub fn decode_rollup_page<T>(r: &RollupType<T>, body: &Json) -> Vec<RollupPoint<T>> {
    let key = json_key(r.path);
    array(body.get("rollupDataPoints"))
        .iter()
        .filter_map(|raw| {
            let raw = raw.as_object()?;
            let start = civil_date_time(raw.get("civilStartTime"))?;
            let value = raw.get(&key).and_then(|u| u.as_object()).and_then(|u| (r.decode)(u));
            Some(RollupPoint { start, value })
        })
        .collect()
}

// MARK: - Activity payloads

#[derive(Clone, Debug)]
pub struct IntervalCount {
    #[allow(dead_code)]
    pub interval: Interval,
    pub value: f64,
}

pub const STEPS: PayloadType<IntervalCount> = PayloadType {
    path: "steps",
    time_filter: TimeFilter::Interval,
    decode: |v| Some(IntervalCount { interval: interval(v.get("interval"))?, value: num(v.get("count")).unwrap_or(0.0) }),
};

pub const DISTANCE: PayloadType<IntervalCount> = PayloadType {
    path: "distance",
    time_filter: TimeFilter::Interval,
    // Metres; the API reports millimetres.
    decode: |v| {
        Some(IntervalCount { interval: interval(v.get("interval"))?, value: num(v.get("millimeters")).unwrap_or(0.0) / 1000.0 })
    },
};

pub const ACTIVE_ZONE_MINUTES: PayloadType<IntervalCount> = PayloadType {
    path: "active-zone-minutes",
    time_filter: TimeFilter::Interval,
    // Cardio and Peak count double, matching Google's own scoring.
    decode: |v| {
        let minutes = num(v.get("activeZoneMinutes")).unwrap_or(0.0);
        let fat_burn = v.get("heartRateZone").and_then(|z| z.as_str()) == Some("FAT_BURN");
        Some(IntervalCount { interval: interval(v.get("interval"))?, value: if fat_burn { minutes } else { minutes * 2.0 } })
    },
};

#[derive(Clone, Debug)]
pub struct SampledValue {
    pub time: DateTime<Utc>,
    pub value: f64,
}

pub const HEART_RATE: PayloadType<SampledValue> = PayloadType {
    path: "heart-rate",
    time_filter: TimeFilter::Sample,
    decode: |v| {
        let time = date(obj(v.get("sampleTime"))?.get("physicalTime"))?;
        Some(SampledValue { time, value: num(v.get("beatsPerMinute")).unwrap_or(0.0) })
    },
};

// MARK: - Daily vitals (one point per calendar date, no time filter: paged newest-first)

#[derive(Clone, Debug)]
pub struct DailyValue {
    pub date: CalendarDate,
    pub value: Option<f64>,
    pub baseline: Option<f64>,
}

fn daily(v: &Json, field: &str, baseline: Option<&str>) -> Option<DailyValue> {
    Some(DailyValue {
        date: calendar_date(v.get("date"))?,
        value: num(v.get(field)),
        baseline: baseline.and_then(|b| num(v.get(b))),
    })
}

pub const DAILY_RESTING_HEART_RATE: PayloadType<DailyValue> =
    PayloadType { path: "daily-resting-heart-rate", time_filter: TimeFilter::Unsupported, decode: |v| daily(v, "beatsPerMinute", None) };

pub const DAILY_HRV: PayloadType<DailyValue> = PayloadType {
    path: "daily-heart-rate-variability",
    time_filter: TimeFilter::Unsupported,
    decode: |v| daily(v, "averageHeartRateVariabilityMilliseconds", None),
};

pub const DAILY_RESPIRATORY_RATE: PayloadType<DailyValue> =
    PayloadType { path: "daily-respiratory-rate", time_filter: TimeFilter::Unsupported, decode: |v| daily(v, "breathsPerMinute", None) };

pub const DAILY_OXYGEN: PayloadType<DailyValue> =
    PayloadType { path: "daily-oxygen-saturation", time_filter: TimeFilter::Unsupported, decode: |v| daily(v, "averagePercentage", None) };

pub const DAILY_SLEEP_TEMPERATURE: PayloadType<DailyValue> = PayloadType {
    path: "daily-sleep-temperature-derivations",
    time_filter: TimeFilter::Unsupported,
    decode: |v| daily(v, "nightlyTemperatureCelsius", Some("baselineTemperatureCelsius")),
};

// MARK: - Sleep

#[derive(Clone, Debug)]
pub struct ApiStage {
    pub start: DateTime<Utc>,
    pub end: DateTime<Utc>,
    pub kind: String,
}

#[derive(Clone, Debug)]
pub struct SleepValue {
    pub interval: Interval,
    pub stages: Vec<ApiStage>,
    pub minutes_asleep: Option<f64>,
    pub minutes_awake: Option<f64>,
}

pub const SLEEP: PayloadType<SleepValue> = PayloadType {
    path: "sleep",
    // A session type: filtered by when it ended; start_time is rejected.
    time_filter: TimeFilter::SessionEnd,
    decode: |v| {
        let interval = interval(v.get("interval"))?;
        let stages = array(v.get("stages"))
            .iter()
            .filter_map(|raw| {
                let raw = raw.as_object()?;
                Some(ApiStage {
                    start: date(raw.get("startTime"))?,
                    end: date(raw.get("endTime"))?,
                    kind: string(raw.get("type")).unwrap_or_else(|| "SLEEP_STAGE_TYPE_UNSPECIFIED".into()),
                })
            })
            .collect();
        let summary = obj(v.get("summary"));
        Some(SleepValue {
            interval,
            stages,
            minutes_asleep: summary.and_then(|s| num(s.get("minutesAsleep"))),
            minutes_awake: summary.and_then(|s| num(s.get("minutesAwake"))),
        })
    },
};

// MARK: - Exercise

#[derive(Clone, Debug)]
pub struct ExerciseValue {
    pub interval: Interval,
    pub activity_type: Option<String>,
    pub display_name: Option<String>,
    pub active_seconds: Option<f64>,
    pub distance_meters: Option<f64>,
    pub kilocalories: Option<f64>,
    pub steps: Option<f64>,
    pub average_heart_rate: Option<f64>,
    pub maximum_heart_rate: Option<f64>,
    pub zones: Option<crate::health::models::HeartRateZones>,
}

/// First present value among several dotted paths.
fn pick<'a>(source: &'a Json, paths: &[&str]) -> Option<&'a Value> {
    for path in paths {
        let mut cur: Option<&Value> = None;
        let mut map = Some(source);
        for seg in path.split('.') {
            cur = map.and_then(|m| m.get(seg));
            map = cur.and_then(|c| c.as_object());
        }
        if let Some(v) = cur.filter(|v| !v.is_null()) {
            return Some(v);
        }
    }
    None
}

/// Protobuf Duration in JSON: `"974s"`.
fn seconds(v: Option<&Value>) -> Option<f64> {
    match v? {
        Value::Number(n) => n.as_f64(),
        Value::String(s) if s.ends_with('s') => s[..s.len() - 1].parse::<f64>().ok().filter(|f| f.is_finite()),
        other => num(Some(other)),
    }
}

pub const EXERCISE: PayloadType<ExerciseValue> = PayloadType {
    path: "exercise",
    // No member is accepted as a filter: paged newest-first, trimmed after.
    time_filter: TimeFilter::Unsupported,
    decode: |v| {
        let interval = interval(v.get("interval"))?;
        let mm = num(pick(v, &["metricsSummary.distanceMillimeters", "metricsSummary.distance.millimeters", "distanceMillimeters"]));
        let m = num(pick(v, &["metricsSummary.distanceMeters", "metricsSummary.distance.meters"]));
        let zones = pick(v, &["metricsSummary.heartRateZoneDurations"]).and_then(|z| z.as_object()).map(|z| {
            crate::health::models::HeartRateZones {
                light: seconds(z.get("lightTime")).unwrap_or(0.0),
                moderate: seconds(z.get("moderateTime")).unwrap_or(0.0),
                vigorous: seconds(z.get("vigorousTime")).unwrap_or(0.0),
                peak: seconds(z.get("peakTime")).unwrap_or(0.0),
            }
        });
        Some(ExerciseValue {
            interval,
            activity_type: string(v.get("exerciseType")),
            display_name: string(v.get("displayName")),
            active_seconds: seconds(v.get("activeDuration")),
            distance_meters: mm.map(|x| x / 1000.0).or(m),
            kilocalories: num(pick(v, &["metricsSummary.caloriesKcal", "metricsSummary.kcal"])),
            steps: num(pick(v, &["metricsSummary.steps"])),
            average_heart_rate: num(pick(v, &["metricsSummary.averageHeartRateBeatsPerMinute"])),
            maximum_heart_rate: num(pick(v, &["metricsSummary.maxHeartRateBeatsPerMinute", "metricsSummary.maximumHeartRateBeatsPerMinute"])),
            zones,
        })
    },
};

// MARK: - Roll-ups

pub const STEPS_ROLLUP: RollupType<f64> =
    RollupType { path: "steps", max_chunk_days: 14, decode: |v| Some(num(v.get("countSum")).unwrap_or(0.0)) };
pub const DISTANCE_ROLLUP: RollupType<f64> =
    RollupType { path: "distance", max_chunk_days: 14, decode: |v| Some(num(v.get("millimetersSum")).unwrap_or(0.0) / 1000.0) };
#[derive(Clone, Debug)]
pub struct ZoneSplit {
    pub fat_burn: f64,
    pub vigorous: f64,
}

impl ZoneSplit {
    /// Google's own scoring: cardio and peak count double.
    pub fn azm(&self) -> f64 {
        self.fat_burn + 2.0 * self.vigorous
    }
}

pub const AZM_ROLLUP: RollupType<ZoneSplit> = RollupType {
    path: "active-zone-minutes",
    max_chunk_days: 14,
    decode: |v| {
        Some(ZoneSplit {
            fat_burn: num(v.get("sumInFatBurnHeartZone")).unwrap_or(0.0),
            vigorous: num(v.get("sumInCardioHeartZone")).unwrap_or(0.0) + num(v.get("sumInPeakHeartZone")).unwrap_or(0.0),
        })
    },
};
pub const ACTIVE_ENERGY_ROLLUP: RollupType<f64> =
    RollupType { path: "active-energy-burned", max_chunk_days: 14, decode: |v| Some(num(v.get("kcalSum")).unwrap_or(0.0)) };
pub const TOTAL_CALORIES_ROLLUP: RollupType<f64> =
    RollupType { path: "total-calories", max_chunk_days: 14, decode: |v| Some(num(v.get("kcalSum")).unwrap_or(0.0)) };

#[derive(Clone, Debug)]
pub struct HeartRateRange {
    pub average: Option<f64>,
    pub minimum: Option<f64>,
    pub maximum: Option<f64>,
}

/// A fortnight of per-second heart rate blows Google's 10 s deadline.
pub const HEART_RATE_ROLLUP: RollupType<HeartRateRange> = RollupType {
    path: "heart-rate",
    max_chunk_days: 7,
    decode: |v| {
        Some(HeartRateRange {
            average: num(v.get("beatsPerMinuteAvg")),
            minimum: num(v.get("beatsPerMinuteMin")),
            maximum: num(v.get("beatsPerMinuteMax")),
        })
    },
};

pub fn decode_paired_devices(body: &Json) -> Vec<crate::health::models::PairedDevice> {
    array(body.get("pairedDevices"))
        .iter()
        .filter_map(|raw| {
            let raw = raw.as_object()?;
            let s = |k: &str| raw.get(k).and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(str::to_string);
            Some(crate::health::models::PairedDevice {
                identifier: s("name").unwrap_or_else(|| uuid::Uuid::new_v4().to_string()),
                display_name: s("displayName").or_else(|| s("modelName")).unwrap_or_else(|| "Device".into()),
                model_name: s("modelName"),
                device_type: s("deviceType"),
            })
        })
        .collect()
}

// MARK: - Fitness and body composition (no documented list filter: paged newest-first)

/// A reading on a calendar day or at an instant, resolved to an instant.
#[derive(Clone, Debug)]
pub struct TimedValue {
    pub time: DateTime<Utc>,
    pub value: f64,
}

fn sample_time(v: &Json) -> Option<DateTime<Utc>> {
    date(obj(v.get("sampleTime")).and_then(|t| t.get("physicalTime")))
}

pub const DAILY_VO2_MAX: PayloadType<TimedValue> = PayloadType {
    path: "daily-vo2-max",
    time_filter: TimeFilter::Unsupported,
    decode: |v| {
        let day = calendar_date(v.get("date"))?;
        let value = num(pick(v, &["vo2Max", "vo2MaxMlPerKgPerMin", "value"]))?;
        Some(TimedValue { time: resolve_calendar_date(day), value })
    },
};

pub const VO2_MAX: PayloadType<TimedValue> = PayloadType {
    path: "vo2-max",
    time_filter: TimeFilter::Unsupported,
    decode: |v| Some(TimedValue { time: sample_time(v)?, value: num(pick(v, &["vo2Max", "vo2MaxMlPerKgPerMin", "value"]))? }),
};

pub const WEIGHT: PayloadType<TimedValue> = PayloadType {
    path: "weight",
    time_filter: TimeFilter::Unsupported,
    // Kilograms. The API reports grams.
    decode: |v| {
        let kg = num(pick(v, &["weightGrams", "grams"])).map(|g| g / 1000.0).or_else(|| num(pick(v, &["weightKilograms", "kilograms"])))?;
        Some(TimedValue { time: sample_time(v)?, value: kg })
    },
};

pub const BODY_FAT: PayloadType<TimedValue> = PayloadType {
    path: "body-fat",
    time_filter: TimeFilter::Unsupported,
    decode: |v| Some(TimedValue { time: sample_time(v)?, value: num(pick(v, &["percentage", "percent", "bodyFatPercentage"]))? }),
};
