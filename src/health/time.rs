//! Calendar helpers. A day is the wearer's day — cut at midnight in
//! `AORTA_TIMEZONE` — never UTC's, and never the server's.

use chrono::{DateTime, Datelike, Days, LocalResult, NaiveDate, NaiveDateTime, TimeZone, Timelike, Utc};
use chrono_tz::Tz;

pub fn tz() -> Tz {
    crate::config::get().tz
}

/// Wall clock in the wearer's zone → instant. A DST gap resolves forward.
pub fn from_local(naive: NaiveDateTime) -> DateTime<Utc> {
    match tz().from_local_datetime(&naive) {
        LocalResult::Single(t) => t.with_timezone(&Utc),
        LocalResult::Ambiguous(a, _) => a.with_timezone(&Utc),
        LocalResult::None => {
            let shifted = naive + chrono::Duration::hours(1);
            tz().from_local_datetime(&shifted).earliest().map(|t| t.with_timezone(&Utc)).unwrap_or_else(|| Utc.from_utc_datetime(&naive))
        }
    }
}

pub fn local(t: DateTime<Utc>) -> NaiveDateTime {
    t.with_timezone(&tz()).naive_local()
}

pub fn local_date(t: DateTime<Utc>) -> NaiveDate {
    local(t).date()
}

pub fn midnight(date: NaiveDate) -> DateTime<Utc> {
    from_local(date.and_hms_opt(0, 0, 0).unwrap())
}

pub fn start_of_day(t: DateTime<Utc>) -> DateTime<Utc> {
    midnight(local_date(t))
}

/// Same wall-clock time, `n` calendar days later (negative goes back).
pub fn add_days(t: DateTime<Utc>, n: i64) -> DateTime<Utc> {
    let l = local(t);
    let moved = if n >= 0 { l.checked_add_days(Days::new(n as u64)) } else { l.checked_sub_days(Days::new((-n) as u64)) };
    from_local(moved.unwrap_or(l))
}

pub fn is_same_day(a: DateTime<Utc>, b: DateTime<Utc>) -> bool {
    local_date(a) == local_date(b)
}

pub fn is_weekend(t: DateTime<Utc>) -> bool {
    let wd = local_date(t).weekday().num_days_from_sunday();
    wd == 0 || wd == 6
}

pub fn local_hour(t: DateTime<Utc>) -> u32 {
    local(t).hour()
}

/// `2026-08-19T01:50:00+02:00` — ISO 8601, wearer's clock face, explicit offset.
pub fn zoned_iso(t: DateTime<Utc>) -> String {
    t.with_timezone(&tz()).format("%Y-%m-%dT%H:%M:%S%:z").to_string()
}

pub fn zoned_day(t: DateTime<Utc>) -> String {
    zoned_iso(t)[..10].to_string()
}

/// `2026-08-19T00:00:00.000Z` — JavaScript's `toISOString`.
pub fn iso_utc(t: DateTime<Utc>) -> String {
    t.format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string()
}

/// Wall clock with no zone designator, for civil-time filters.
pub fn civil(t: DateTime<Utc>) -> String {
    local(t).format("%Y-%m-%dT%H:%M:%S").to_string()
}

pub fn clamp(v: f64, lo: f64, hi: f64) -> f64 {
    v.max(lo).min(hi)
}

/// JavaScript's `Math.round`: halves go up, including for negatives.
pub fn js_round(v: f64) -> f64 {
    (v + 0.5).floor()
}

/// Serde helpers so numbers leave as JavaScript would print them: an integral
/// float is `12`, not `12.0`.
pub mod num {
    use serde::{Deserialize, Deserializer, Serializer};

    pub fn value(v: f64) -> serde_json::Value {
        if v.is_finite() && v.fract() == 0.0 && v.abs() < 9.0e15 {
            serde_json::Value::from(v as i64)
        } else {
            serde_json::Number::from_f64(v).map(serde_json::Value::Number).unwrap_or(serde_json::Value::Null)
        }
    }
    pub fn opt_value(v: Option<f64>) -> serde_json::Value {
        v.map(value).unwrap_or(serde_json::Value::Null)
    }
    pub fn serialize<S: Serializer>(v: &f64, s: S) -> Result<S::Ok, S::Error> {
        serde::Serialize::serialize(&value(*v), s)
    }
    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<f64, D::Error> {
        f64::deserialize(d)
    }
    pub mod opt {
        use serde::{Deserialize, Deserializer, Serializer};
        pub fn serialize<S: Serializer>(v: &Option<f64>, s: S) -> Result<S::Ok, S::Error> {
            serde::Serialize::serialize(&super::opt_value(*v), s)
        }
        pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<Option<f64>, D::Error> {
            Option::<f64>::deserialize(d)
        }
    }
}

/// Dates on the wire as JavaScript writes them (`…T00:00:00.000Z`).
pub mod jsdate {
    use chrono::{DateTime, Utc};
    use serde::{Deserialize, Deserializer, Serializer};
    pub fn serialize<S: Serializer>(v: &DateTime<Utc>, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&super::iso_utc(*v))
    }
    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<DateTime<Utc>, D::Error> {
        DateTime::<Utc>::deserialize(d)
    }
}

/// A `google.type.Date` at the wearer's midnight.
pub fn resolve_day(d: crate::google::dto::CalendarDate) -> DateTime<Utc> {
    crate::google::dto::resolve_calendar_date(d)
}
