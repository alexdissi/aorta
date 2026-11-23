//! Aorta Age — how old this body is behaving, against how old it is.
//! Ported from Lumen's `lumen-age.ts`, factor for factor.
//!
//! Each factor scores -1…+1 against a reference (positive = better) and can
//! move the result by at most its weight; the total swing is capped at ±9
//! years. VO₂ max, lean mass and strength are absent because Google Health
//! exposes none of them — the model doesn't pretend to have them.

use chrono::{DateTime, NaiveDate, Timelike, Utc};

use super::models::{night_day, sleep_efficiency, stage_minutes, DailySummary, SleepSession, SleepStageKind};
use super::time::{clamp, js_round, local, midnight};

const MAX_SWING: f64 = 9.0;
/// Used only to work out how much of the model was missing.
const FALLBACK_WEIGHTS: [f64; 9] = [3.0, 3.5, 2.5, 2.0, 1.5, 2.0, 2.5, 1.0, 1.0];

pub struct Factor {
    pub key: &'static str,
    pub title: &'static str,
    pub reading: String,
    pub reference: String,
    pub score: f64,
    pub years: f64,
    pub weight: f64,
}

#[allow(dead_code)]
pub struct AortaAge {
    pub chronological: f64,
    pub biological: f64,
    pub delta: f64,
    pub factors: Vec<Factor>,
    pub coverage: f64,
}

struct Input {
    key: &'static str,
    title: &'static str,
    weight: f64,
    reading: String,
    reference: String,
    score: f64,
}

/// Fractional years, so a birthday mid-window doesn't jump the number.
pub fn chronological_age(birth: NaiveDate, on: DateTime<Utc>) -> f64 {
    let born = midnight(birth);
    (on - born).num_milliseconds() as f64 / (365.2425 * 24.0 * 3_600_000.0)
}

fn mean(v: &[f64]) -> f64 {
    v.iter().sum::<f64>() / v.len() as f64
}

pub fn compute(birth: NaiveDate, summaries: &[DailySummary], nights: &[SleepSession], start: DateTime<Utc>, end: DateTime<Utc>) -> Option<AortaAge> {
    let chronological = chronological_age(birth, end);
    if !chronological.is_finite() || chronological <= 0.0 {
        return None;
    }
    let days: Vec<&DailySummary> = summaries.iter().filter(|s| s.day >= start && s.day <= end).collect();
    let nights: Vec<&SleepSession> = nights
        .iter()
        .filter(|n| {
            let d = night_day(n);
            d >= start && d <= end
        })
        .collect();

    let candidates = [
        resting_heart_rate(&days),
        variability(&days, chronological),
        sleep_duration(&nights),
        sleep_consistency(&nights),
        sleep_quality(&nights),
        steps(&days),
        zone_minutes(&days),
        blood_oxygen(&days),
        respiratory(&days),
    ];
    let total: f64 = candidates.iter().flatten().map(|f| f.weight).sum();
    if total == 0.0 {
        return None;
    }
    let possible: f64 = candidates.iter().zip(FALLBACK_WEIGHTS).map(|(f, w)| f.as_ref().map(|f| f.weight).unwrap_or(w)).sum();
    // Weights renormalised over the factors that have data.
    let scale = MAX_SWING / total;
    let mut factors: Vec<Factor> = candidates
        .into_iter()
        .flatten()
        .map(|f| Factor {
            key: f.key,
            title: f.title,
            reading: f.reading,
            reference: f.reference,
            score: f.score,
            years: -f.score * f.weight * scale,
            weight: f.weight * scale,
        })
        .collect();
    let delta = clamp(factors.iter().map(|f| f.years).sum(), -MAX_SWING, MAX_SWING);
    factors.sort_by(|a, b| a.years.partial_cmp(&b.years).unwrap_or(std::cmp::Ordering::Equal));
    Some(AortaAge { chronological, biological: (chronological + delta).max(18.0), delta, factors, coverage: total / possible })
}

fn resting_heart_rate(days: &[&DailySummary]) -> Option<Input> {
    let v: Vec<f64> = days.iter().filter_map(|d| d.resting_heart_rate).collect();
    if v.len() < 3 {
        return None;
    }
    let avg = mean(&v);
    Some(Input {
        key: "resting-heart-rate",
        title: "Resting heart rate",
        weight: 3.0,
        reading: format!("{} bpm", js_round(avg)),
        reference: "60 bpm".into(),
        score: clamp((60.0 - avg) / 10.0, -1.0, 1.0),
    })
}

fn variability(days: &[&DailySummary], age: f64) -> Option<Input> {
    let v: Vec<f64> = days.iter().filter_map(|d| d.heart_rate_variability_milliseconds).collect();
    if v.len() < 3 {
        return None;
    }
    let avg = mean(&v);
    // HRV falls with age, so the reference does too.
    let expected = (65.0 - 0.65 * (age - 20.0)).max(20.0);
    Some(Input {
        key: "heart-rate-variability",
        title: "Heart rate variability",
        weight: 3.5,
        reading: format!("{} ms", js_round(avg)),
        reference: format!("{} ms for {}", js_round(expected), js_round(age)),
        score: clamp((avg - expected) / expected, -1.0, 1.0),
    })
}

fn sleep_duration(nights: &[&SleepSession]) -> Option<Input> {
    if nights.len() < 3 {
        return None;
    }
    let avg = mean(&nights.iter().map(|n| n.minutes_asleep).collect::<Vec<_>>());
    Some(Input {
        key: "sleep-duration",
        title: "Sleep duration",
        weight: 2.5,
        reading: hours(avg),
        reference: "7h 30m".into(),
        score: clamp((avg - 450.0) / 60.0, -1.0, 1.0),
    })
}

/// Sleep midpoints wrap around midnight: averaged as angles, spread from the
/// resultant length (circular standard deviation).
fn sleep_consistency(nights: &[&SleepSession]) -> Option<Input> {
    if nights.len() < 4 {
        return None;
    }
    let angles: Vec<f64> = nights
        .iter()
        .map(|n| {
            let mid = n.start_date + (n.end_date - n.start_date) / 2;
            let l = local(mid);
            let minutes = (l.hour() * 60 + l.minute()) as f64;
            minutes / 1440.0 * 2.0 * std::f64::consts::PI
        })
        .collect();
    let x = mean(&angles.iter().map(|a| a.cos()).collect::<Vec<_>>());
    let y = mean(&angles.iter().map(|a| a.sin()).collect::<Vec<_>>());
    let r = x.hypot(y);
    if r == 0.0 {
        return None;
    }
    let spread = (-2.0 * r.ln()).sqrt() / (2.0 * std::f64::consts::PI) * 1440.0;
    Some(Input {
        key: "sleep-consistency",
        title: "Sleep consistency",
        weight: 2.0,
        reading: format!("±{} min", js_round(spread)),
        reference: "±30 min".into(),
        score: clamp((60.0 - spread) / 60.0, -1.0, 1.0),
    })
}

fn sleep_quality(nights: &[&SleepSession]) -> Option<Input> {
    if nights.len() < 3 {
        return None;
    }
    let restorative = mean(
        &nights
            .iter()
            .map(|n| {
                if n.minutes_asleep <= 0.0 {
                    0.0
                } else {
                    (stage_minutes(n, SleepStageKind::Deep) + stage_minutes(n, SleepStageKind::Rem)) / n.minutes_asleep
                }
            })
            .collect::<Vec<_>>(),
    );
    let efficiency = mean(&nights.iter().map(|n| sleep_efficiency(n)).collect::<Vec<_>>());
    let rs = clamp((restorative - 0.4) / 0.15, -1.0, 1.0);
    let es = clamp((efficiency - 0.88) / 0.08, -1.0, 1.0);
    Some(Input {
        key: "sleep-quality",
        title: "Deep and REM",
        weight: 1.5,
        reading: format!("{}% of sleep", js_round(restorative * 100.0)),
        reference: "40%".into(),
        score: clamp(rs * 0.65 + es * 0.35, -1.0, 1.0),
    })
}

fn steps(days: &[&DailySummary]) -> Option<Input> {
    let v: Vec<f64> = days.iter().map(|d| d.steps).filter(|s| *s > 0.0).collect();
    if v.len() < 5 {
        return None;
    }
    let avg = mean(&v);
    Some(Input {
        key: "steps",
        title: "Daily steps",
        weight: 2.0,
        reading: format!("{} a day", thousands(js_round(avg) as i64)),
        reference: "8,000 a day".into(),
        score: clamp((avg - 8_000.0) / 4_000.0, -1.0, 1.0),
    })
}

fn zone_minutes(days: &[&DailySummary]) -> Option<Input> {
    if days.len() < 7 {
        return None;
    }
    let weekly = mean(&days.iter().map(|d| d.active_zone_minutes).collect::<Vec<_>>()) * 7.0;
    Some(Input {
        key: "zone-minutes",
        title: "Zone minutes",
        weight: 2.5,
        reading: format!("{} a week", js_round(weekly)),
        reference: "150 a week".into(),
        score: clamp((weekly - 150.0) / 150.0, -1.0, 1.0),
    })
}

fn blood_oxygen(days: &[&DailySummary]) -> Option<Input> {
    let v: Vec<f64> = days.iter().filter_map(|d| d.average_oxygen_saturation).collect();
    if v.len() < 3 {
        return None;
    }
    let avg = mean(&v);
    Some(Input {
        key: "blood-oxygen",
        title: "Blood oxygen",
        weight: 1.0,
        reading: format!("{avg:.1}%"),
        reference: "96%".into(),
        score: clamp((avg - 96.0) / 2.0, -1.0, 1.0),
    })
}

/// How far the nights drifted from the wearer's own breathing baseline.
fn respiratory(days: &[&DailySummary]) -> Option<Input> {
    let v: Vec<f64> = days.iter().filter_map(|d| d.respiratory_rate).collect();
    if v.len() < 7 {
        return None;
    }
    let m = mean(&v);
    let sd = (v.iter().map(|x| (x - m).powi(2)).sum::<f64>() / v.len() as f64).sqrt();
    if sd <= 0.0 {
        return None;
    }
    let drift = sd / m;
    Some(Input {
        key: "respiratory-rate",
        title: "Breathing stability",
        weight: 1.0,
        reading: format!("±{:.1}%", drift * 100.0),
        reference: "±3%".into(),
        score: clamp((0.03 - drift) / 0.03, -1.0, 1.0),
    })
}

fn hours(minutes: f64) -> String {
    let whole = js_round(minutes) as i64;
    format!("{}h {}m", whole / 60, whole % 60)
}

fn thousands(n: i64) -> String {
    let s = n.abs().to_string();
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 {
            out.push(',');
        }
        out.push(c);
    }
    if n < 0 {
        format!("-{out}")
    } else {
        out
    }
}

// MARK: - WHOOP-style model
//
// The nine contributors WHOOP Age publishes — sleep duration, sleep
// consistency, steps, time in HR zones 1-3, time in zones 4-5, strength
// activity, VO₂ max, resting heart rate, lean body mass — over a six-month
// window, plus Pace of Aging from the last 30 days. WHOOP's exact reference
// values are not public: the break-even points here are the public guidance
// they are built on (WHO activity minutes, 7.5 h sleep, 8 000 steps,
// age- and sex-normed VO₂ max).

#[derive(Clone, Copy, PartialEq)]
pub enum Sex {
    Male,
    Female,
}

impl Sex {
    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "male" | "m" | "man" | "homme" => Some(Self::Male),
            "female" | "f" | "woman" | "femme" => Some(Self::Female),
            _ => None,
        }
    }
    pub fn key(self) -> &'static str {
        match self {
            Self::Male => "male",
            Self::Female => "female",
        }
    }
}

const WHOOP_SWING: f64 = 10.0;
const WHOOP_WEIGHTS: [f64; 9] = [2.0, 1.5, 2.0, 1.5, 2.0, 1.5, 3.5, 2.0, 2.0];

pub struct WhoopAge {
    pub chronological: f64,
    pub biological: f64,
    pub delta: f64,
    pub coverage: f64,
    pub factors: Vec<Factor>,
}

pub struct Inputs<'a> {
    pub summaries: &'a [DailySummary],
    pub nights: &'a [SleepSession],
    pub workouts: &'a [super::models::Workout],
    pub vo2: &'a [super::models::DatedValue],
    pub body: &'a [super::models::BodySample],
}

fn is_strength(kind: Option<&str>) -> bool {
    let k = kind.unwrap_or("").to_ascii_uppercase();
    ["STRENGTH", "WEIGHT", "CALISTHENICS", "CROSSFIT", "CIRCUIT", "FUNCTIONAL", "BODYWEIGHT", "KETTLEBELL", "RESISTANCE"]
        .iter()
        .any(|w| k.contains(w))
}

pub fn whoop_style(birth: NaiveDate, sex: Option<Sex>, data: &Inputs, start: DateTime<Utc>, end: DateTime<Utc>) -> Option<WhoopAge> {
    let age = chronological_age(birth, end);
    if !age.is_finite() || age <= 0.0 {
        return None;
    }
    let days: Vec<&DailySummary> = data.summaries.iter().filter(|s| s.day >= start && s.day <= end).collect();
    let nights: Vec<&SleepSession> = data.nights.iter().filter(|n| { let d = night_day(n); d >= start && d <= end }).collect();
    let weeks = ((end - start).num_days() as f64 + 1.0) / 7.0;

    let candidates: [Option<Input>; 9] = [
        sleep_duration(&nights),
        sleep_consistency(&nights),
        steps(&days),
        weekly_zone(&days, "zones-1-3", "HR zones 1-3", |d| d.moderate_zone_minutes, 150.0, weeks),
        weekly_zone(&days, "zones-4-5", "HR zones 4-5", |d| d.vigorous_zone_minutes, 75.0, weeks),
        strength(data.workouts, start, end, weeks, days.len()),
        vo2_max(data.vo2, start, end, age, sex),
        resting_heart_rate(&days),
        lean_mass(data.body, start, end, sex),
    ];
    let present: Vec<(Input, f64)> = candidates.into_iter().zip(WHOOP_WEIGHTS).filter_map(|(c, w)| c.map(|c| (c, w))).collect();
    let total: f64 = present.iter().map(|(_, w)| w).sum();
    if total == 0.0 {
        return None;
    }
    let possible: f64 = WHOOP_WEIGHTS.iter().sum();
    let scale = WHOOP_SWING / total;
    let mut factors: Vec<Factor> = present
        .into_iter()
        .map(|(f, w)| Factor { key: f.key, title: f.title, reading: f.reading, reference: f.reference, score: f.score, years: -f.score * w * scale, weight: w * scale })
        .collect();
    let delta = clamp(factors.iter().map(|f| f.years).sum(), -WHOOP_SWING, WHOOP_SWING);
    factors.sort_by(|a, b| a.years.partial_cmp(&b.years).unwrap_or(std::cmp::Ordering::Equal));
    Some(WhoopAge { chronological: age, biological: (age + delta).max(18.0), delta, coverage: total / possible, factors })
}

/// Pace of Aging, as WHOOP defines it: if the last 30 days continued for the
/// next five months, how many years would WHOOP Age move per calendar year?
/// Over five months the 6-month window becomes 5/6 recent behaviour, so
/// Δage = 5/12 (calendar) + 5/6 · (age₃₀ − age₁₈₀), and pace = Δage ÷ 5/12.
pub fn pace_of_aging(six_months: &WhoopAge, last_30: &WhoopAge) -> f64 {
    clamp(1.0 + 2.0 * (last_30.biological - six_months.biological), -1.0, 3.0)
}

fn weekly_zone(days: &[&DailySummary], key: &'static str, title: &'static str, read: fn(&DailySummary) -> Option<f64>, target: f64, weeks: f64) -> Option<Input> {
    let v: Vec<f64> = days.iter().filter_map(|d| read(d)).collect();
    if v.len() < 7 {
        return None;
    }
    let weekly = mean(&v) * 7.0;
    let _ = weeks;
    Some(Input {
        key,
        title,
        weight: 0.0,
        reading: format!("{} min a week", js_round(weekly)),
        reference: format!("{} min a week", target as i64),
        score: clamp((weekly - target) / target, -1.0, 1.0),
    })
}

fn strength(workouts: &[super::models::Workout], start: DateTime<Utc>, end: DateTime<Utc>, weeks: f64, days_with_data: usize) -> Option<Input> {
    // Without a couple of weeks of activity data, "no strength sessions" means nothing.
    if days_with_data < 14 {
        return None;
    }
    let end_excl = end + chrono::Duration::days(1);
    let minutes: f64 = workouts
        .iter()
        .filter(|w| w.start_date >= start && w.start_date < end_excl && is_strength(w.activity_type.as_deref()))
        .map(super::models::workout_minutes)
        .sum();
    let weekly = minutes / weeks.max(1.0);
    Some(Input {
        key: "strength",
        title: "Strength activity",
        weight: 0.0,
        reading: format!("{} min a week", js_round(weekly)),
        reference: "60 min a week".into(),
        score: clamp((weekly - 60.0) / 60.0, -1.0, 1.0),
    })
}

/// Expected VO₂ max for age and sex — roughly the 50th–60th percentile of
/// published cardiorespiratory norms, declining ~0.35–0.4 per year after 20.
fn expected_vo2(age: f64, sex: Option<Sex>) -> f64 {
    let male = 49.0 - 0.38 * (age - 20.0);
    let female = 41.0 - 0.33 * (age - 20.0);
    match sex {
        Some(Sex::Male) => male,
        Some(Sex::Female) => female,
        None => (male + female) / 2.0,
    }
    .max(20.0)
}

fn vo2_max(vo2: &[super::models::DatedValue], start: DateTime<Utc>, end: DateTime<Utc>, age: f64, sex: Option<Sex>) -> Option<Input> {
    let end_excl = end + chrono::Duration::days(1);
    let v: Vec<f64> = vo2.iter().filter(|x| x.date >= start && x.date < end_excl).map(|x| x.value).collect();
    if v.is_empty() {
        return None;
    }
    let avg = mean(&v);
    let expected = expected_vo2(age, sex);
    let who = sex.map(|s| format!(" ({})", s.key())).unwrap_or_default();
    Some(Input {
        key: "vo2-max",
        title: "VO₂ max",
        weight: 0.0,
        reading: format!("{avg:.1} ml/kg/min"),
        reference: format!("{expected:.0} for {}{who}", js_round(age)),
        score: clamp((avg - expected) / (0.15 * expected), -1.0, 1.0),
    })
}

/// Lean mass, read through body-fat percentage (Google Health has no height,
/// so a lean-mass index can't be normalised; body fat carries the same signal).
fn lean_mass(body: &[super::models::BodySample], start: DateTime<Utc>, end: DateTime<Utc>, sex: Option<Sex>) -> Option<Input> {
    let end_excl = end + chrono::Duration::days(1);
    let recent: Vec<&super::models::BodySample> = body.iter().filter(|b| b.time >= start && b.time < end_excl && b.body_fat_percent.is_some()).collect();
    let latest = recent.iter().max_by_key(|b| b.time)?;
    let fat = latest.body_fat_percent?;
    let reference = match sex {
        Some(Sex::Male) => 18.0,
        Some(Sex::Female) => 25.0,
        None => 21.5,
    };
    let lean = latest.weight_kg.map(|w| format!(" · {:.1} kg lean", w * (1.0 - fat / 100.0))).unwrap_or_default();
    Some(Input {
        key: "lean-body-mass",
        title: "Lean body mass",
        weight: 0.0,
        reading: format!("{fat:.1}% body fat{lean}"),
        reference: format!("{reference:.0}% body fat"),
        score: clamp((reference - fat) / 7.0, -1.0, 1.0),
    })
}
