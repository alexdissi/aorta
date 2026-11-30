use std::collections::BTreeMap;

use chrono::{DateTime, Duration, NaiveDate, Timelike, Utc};

use super::models::{night_day, DailySummary, SleepSession};
use super::time::{local, local_date, midnight};

pub const WINDOW_DAYS: i64 = 90;
const G: f64 = 0.1;
const MIN_VALID_WEEKS: usize = 5;
const MIN_HEALTH_AGE: f64 = 18.0;

const W_SLEEP: f64 = 0.8790;
const W_RHR: f64 = 0.7066;
const W_AZM: f64 = 0.6950;
const W_STEPS: f64 = 0.4773;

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

pub struct Inputs<'a> {
    pub summaries: &'a [DailySummary],
    pub nights: &'a [SleepSession],
    pub vo2: &'a [super::models::DatedValue],
    pub body: &'a [super::models::BodySample],
}

pub struct Domain {
    pub key: &'static str,
    pub core: bool,
    pub value: Option<f64>,
    pub expected: Option<f64>,
    pub weight: f64,
    pub log_hr: f64,
    pub years: f64,
}

impl Domain {
    pub fn measured(&self) -> bool {
        self.value.is_some()
    }
    pub fn hazard_ratio(&self) -> f64 {
        (self.weight * self.log_hr).exp()
    }
}

pub struct HealthAge {
    pub chronological: f64,
    pub health_age: f64,
    pub delta: f64,
    pub valid_weeks: usize,
    pub domains: Vec<Domain>,
}

pub fn chronological_age(birth: NaiveDate, on: DateTime<Utc>) -> f64 {
    let born = midnight(birth);
    (on - born).num_milliseconds() as f64 / (365.2425 * 24.0 * 3_600_000.0)
}

fn mean(v: &[f64]) -> Option<f64> {
    (!v.is_empty()).then(|| v.iter().sum::<f64>() / v.len() as f64)
}

pub fn log_hr_rhr(rhr: f64) -> f64 {
    if rhr <= 60.0 {
        0.0
    } else if rhr <= 70.0 {
        (rhr - 60.0) / 10.0 * 1.08f64.ln()
    } else {
        1.08f64.ln() + (rhr - 70.0) / 20.0 * (1.33f64.ln() - 1.08f64.ln())
    }
}

pub fn log_hr_steps(steps: f64) -> f64 {
    (steps.min(9000.0) - 8000.0) / 1000.0 * 0.88f64.ln()
}

pub fn log_hr_sleep(hours: f64) -> f64 {
    if hours < 6.0 {
        (6.0 - hours) * 1.20f64.ln()
    } else if hours <= 9.0 {
        0.0
    } else {
        (hours - 9.0) * 1.34f64.ln()
    }
}

pub fn log_hr_azm(weekly: f64) -> f64 {
    let (l76, l71, l68) = (0.76f64.ln(), 0.71f64.ln(), 0.68f64.ln());
    if weekly < 115.0 {
        0.0
    } else if weekly < 245.0 {
        (weekly - 115.0) / 130.0 * l76
    } else if weekly < 418.0 {
        l76 + (weekly - 245.0) / 173.0 * (l71 - l76)
    } else if weekly < 500.0 {
        l71 + (weekly - 418.0) / 82.0 * (l68 - l71)
    } else {
        l68
    }
}

pub fn expected_vo2(age: f64, sex: Sex, weight_kg: f64) -> f64 {
    let female = if sex == Sex::Female { 1.0 } else { 0.0 };
    79.9 - 0.39 * age - 13.7 * female - 0.127 * (weight_kg * 2.204_622_6)
}

pub fn log_hr_vo2(measured: f64, expected: f64) -> f64 {
    (measured - expected) / 3.5 * 0.88f64.ln()
}

pub fn log_hr_regularity(sd_minutes: f64) -> f64 {
    let sd = sd_minutes.min(120.0);
    let (l116, l152, l211) = (1.16f64.ln(), 1.52f64.ln(), 2.11f64.ln());
    if sd <= 30.0 {
        0.0
    } else if sd <= 60.0 {
        (sd - 30.0) / 30.0 * l116
    } else if sd <= 90.0 {
        l116 + (sd - 60.0) / 30.0 * (l152 - l116)
    } else {
        l152 + (sd - 90.0) / 30.0 * (l211 - l152)
    }
}

fn domain(key: &'static str, core: bool, weight: f64, value: Option<f64>, expected: Option<f64>, log_hr: impl Fn(f64) -> f64) -> Domain {
    let lh = value.map(&log_hr).unwrap_or(0.0);
    let w = if value.is_some() { weight } else { 0.0 };
    Domain { key, core, value, expected, weight: w, log_hr: lh, years: w * lh / G }
}

fn main_sleeps<'a>(nights: &'a [SleepSession], start: NaiveDate, end: NaiveDate) -> BTreeMap<NaiveDate, &'a SleepSession> {
    let mut by_day: BTreeMap<NaiveDate, &SleepSession> = BTreeMap::new();
    for n in nights {
        let d = local_date(night_day(n));
        if d < start || d > end {
            continue;
        }
        match by_day.get(&d) {
            Some(prev) if prev.minutes_asleep >= n.minutes_asleep => {}
            _ => {
                by_day.insert(d, n);
            }
        }
    }
    by_day
}

fn midpoint_sd(nights: &[&SleepSession]) -> Option<f64> {
    if nights.len() < 7 {
        return None;
    }
    let angles: Vec<f64> = nights
        .iter()
        .map(|n| {
            let l = local(n.start_date + (n.end_date - n.start_date) / 2);
            (l.hour() * 60 + l.minute()) as f64 / 1440.0 * std::f64::consts::TAU
        })
        .collect();
    let x = angles.iter().map(|a| a.cos()).sum::<f64>() / angles.len() as f64;
    let y = angles.iter().map(|a| a.sin()).sum::<f64>() / angles.len() as f64;
    let r = x.hypot(y).clamp(1e-9, 1.0);
    Some((-2.0 * r.ln()).sqrt() / std::f64::consts::TAU * 1440.0)
}

pub fn compute(birth: NaiveDate, sex: Option<Sex>, data: &Inputs, end_day: NaiveDate) -> Option<HealthAge> {
    let start_day = end_day - Duration::days(WINDOW_DAYS - 1);
    let chronological = chronological_age(birth, midnight(end_day));
    if !chronological.is_finite() || chronological <= 0.0 {
        return None;
    }

    let days: BTreeMap<NaiveDate, &DailySummary> = data
        .summaries
        .iter()
        .map(|s| (local_date(s.day), s))
        .filter(|(d, _)| *d >= start_day && *d <= end_day)
        .collect();
    let sleeps = main_sleeps(data.nights, start_day, end_day);

    let complete = |d: NaiveDate| days.get(&d).is_some_and(|s| s.steps > 0.0 && s.resting_heart_rate.is_some()) && sleeps.contains_key(&d);
    let valid_weeks = (0..WINDOW_DAYS / 7)
        .filter(|w| (0..7).filter(|i| complete(start_day + Duration::days(w * 7 + i))).count() >= 2)
        .count();
    if valid_weeks < MIN_VALID_WEEKS {
        return None;
    }

    let active: Vec<&&DailySummary> = days.values().filter(|s| s.steps > 0.0).collect();
    let steps = mean(&active.iter().map(|s| s.steps).collect::<Vec<_>>());
    let azm = mean(&active.iter().map(|s| s.active_zone_minutes).collect::<Vec<_>>()).map(|d| d * 7.0);
    let rhr = mean(&days.values().filter_map(|s| s.resting_heart_rate).collect::<Vec<_>>());
    let sleep = mean(&sleeps.values().map(|n| n.minutes_asleep / 60.0).collect::<Vec<_>>());

    let end = midnight(end_day) + Duration::days(1);
    let start = midnight(start_day);
    let vo2 = mean(&data.vo2.iter().filter(|v| v.date >= start && v.date < end).map(|v| v.value).collect::<Vec<_>>());
    let weight = data
        .body
        .iter()
        .filter(|b| b.time < end && b.time >= end - Duration::days(365))
        .filter_map(|b| b.weight_kg.map(|w| (b.time, w)))
        .max_by_key(|(t, _)| *t)
        .map(|(_, w)| w);
    let expected = match (sex, weight) {
        (Some(s), Some(w)) if vo2.is_some() => Some(expected_vo2(chronological, s, w)),
        _ => None,
    };
    let vo2_value = expected.and(vo2);
    let regularity = midpoint_sd(&sleeps.values().copied().collect::<Vec<_>>());

    let domains = vec![
        domain("rhr", true, W_RHR, rhr, None, log_hr_rhr),
        domain("steps", true, W_STEPS, steps, None, log_hr_steps),
        domain("sleepDuration", true, W_SLEEP, sleep, None, log_hr_sleep),
        domain("azm", true, W_AZM, azm, None, log_hr_azm),
        domain("vo2max", false, 1.0, vo2_value, expected, |m| log_hr_vo2(m, expected.unwrap_or(m))),
        domain("sleepRegularity", false, 1.0, regularity, None, log_hr_regularity),
        domain("insulinResistance", false, 1.0, None, None, |_| 0.0),
    ];
    let delta: f64 = domains.iter().map(|d| d.years).sum();
    let health_age = (chronological + delta).max(MIN_HEALTH_AGE);
    Some(HealthAge { chronological, health_age, delta: health_age - chronological, valid_weeks, domains })
}

pub fn trend_label(change: f64) -> &'static str {
    if change <= -1.0 {
        "improved"
    } else if change >= 1.0 {
        "deteriorated"
    } else {
        "stable"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paper_ceilings() {
        let core = W_STEPS * log_hr_steps(20_000.0) / G + W_AZM * log_hr_azm(1000.0) / G;
        assert!((core - -3.292).abs() < 0.01, "{core}");
        assert!((log_hr_steps(9000.0) / G - -1.278).abs() < 0.01);
        assert!((log_hr_azm(500.0) / G - -3.857).abs() < 0.01);
        assert!((log_hr_regularity(120.0) / G - 7.467).abs() < 0.01);
        assert_eq!(log_hr_rhr(55.0), 0.0);
        assert_eq!(log_hr_sleep(7.5), 0.0);
    }
}
