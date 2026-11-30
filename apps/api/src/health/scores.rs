//! Scores Aorta computes itself, ported weight for weight from Lumen.
//!
//! The Google Health API has **no** stress, readiness or recovery type. These
//! are derived from what it does measure, against the wearer's own trailing
//! baseline, and must always be presented as estimates.

use chrono::Utc;

use super::models::{sleep_efficiency, stage_minutes, DailySummary, HeartRateSample, SleepSession, SleepStageKind};
use super::time::{clamp, js_round, local_hour};
use crate::config::Goals;

#[derive(Clone, Debug)]
pub struct StressReading {
    pub level: f64,
    pub high_minutes: f64,
    pub low_minutes: f64,
    pub average_minutes: f64,
}

pub fn stress_band(r: &StressReading) -> &'static str {
    if r.level < 34.0 {
        "low"
    } else if r.level < 67.0 {
        "moderate"
    } else {
        "high"
    }
}

pub struct DailyScores {
    pub effort: f64,
    pub recovery: Option<f64>,
    pub sleep: Option<f64>,
    pub stress: Option<StressReading>,
    pub energy: Option<f64>,
}

/// Mean and spread of a metric over the wearer's history.
struct Baseline {
    mean: f64,
    sd: f64,
    count: usize,
}

impl Baseline {
    fn from(values: &[f64]) -> Option<Self> {
        if values.is_empty() {
            return None;
        }
        let n = values.len() as f64;
        let mean = values.iter().sum::<f64>() / n;
        let variance = values.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / n;
        Some(Self { mean, sd: variance.sqrt(), count: values.len() })
    }
    /// A week of history before a verdict is offered.
    fn reliable(&self) -> bool {
        self.count >= 7 && self.sd > 0.0
    }
    fn z(&self, value: f64) -> Option<f64> {
        self.reliable().then(|| (value - self.mean) / self.sd)
    }
}

pub fn sleep_score(night: &SleepSession, goal_minutes: f64) -> f64 {
    let duration = clamp(night.minutes_asleep / goal_minutes.max(1.0), 0.0, 1.0);
    let efficiency = clamp(sleep_efficiency(night), 0.0, 1.0);
    let restorative = stage_minutes(night, SleepStageKind::Deep) + stage_minutes(night, SleepStageKind::Rem);
    // ~40% deep + REM is the usual healthy-adult figure.
    let restoration = if night.minutes_asleep > 0.0 {
        clamp(restorative / night.minutes_asleep / 0.4, 0.0, 1.0)
    } else {
        0.0
    };
    clamp(duration * 50.0 + efficiency * 25.0 + restoration * 25.0, 0.0, 100.0)
}

pub fn effort_score(day: &DailySummary, history: &[DailySummary], goals: &Goals) -> f64 {
    let zone_share = clamp(day.active_zone_minutes / goals.zone_minutes.max(1.0), 0.0, 1.0);
    let energies: Vec<f64> = history.iter().map(|e| e.active_energy_kilocalories).filter(|v| *v > 0.0).collect();
    let energy_share = match Baseline::from(&energies) {
        Some(b) => clamp(day.active_energy_kilocalories / b.mean.max(1.0), 0.0, 1.0),
        None => clamp(day.active_energy_kilocalories / 600.0, 0.0, 1.0),
    };
    let step_share = clamp(day.steps / goals.steps.max(1.0), 0.0, 1.0);
    clamp(zone_share * 50.0 + energy_share * 30.0 + step_share * 20.0, 0.0, 100.0)
}

/// Weighted blend of what is available, weights renormalised over it.
pub fn recovery_score(day: &DailySummary, history: &[DailySummary], sleep: Option<f64>) -> Option<f64> {
    let mut weighted: Vec<(f64, f64)> = Vec::new();

    if let Some(hrv) = day.heart_rate_variability_milliseconds {
        let values: Vec<f64> = history.iter().filter_map(|e| e.heart_rate_variability_milliseconds).collect();
        if let Some(z) = Baseline::from(&values).and_then(|b| b.z(hrv)) {
            weighted.push((clamp(0.5 + z / 4.0, 0.0, 1.0) * 100.0, 0.4));
        }
    }
    // Lower resting heart rate is better: the z-score is inverted.
    if let Some(rhr) = day.resting_heart_rate {
        let values: Vec<f64> = history.iter().filter_map(|e| e.resting_heart_rate).collect();
        if let Some(z) = Baseline::from(&values).and_then(|b| b.z(rhr)) {
            weighted.push((clamp(0.5 - z / 4.0, 0.0, 1.0) * 100.0, 0.3));
        }
    }
    if let Some(s) = sleep {
        weighted.push((s, 0.3));
    }
    if weighted.is_empty() {
        return None;
    }
    let total: f64 = weighted.iter().map(|(_, w)| w).sum();
    let sum: f64 = weighted.iter().map(|(v, w)| v * w).sum();
    Some(clamp(sum / total, 0.0, 100.0))
}

/// Heart rate above resting, minute by minute. A crude proxy, and labelled so.
pub fn stress_reading(samples: &[HeartRateSample], resting: Option<f64>) -> Option<StressReading> {
    let resting = resting.filter(|r| *r > 0.0)?;
    if samples.len() <= 2 {
        return None;
    }
    let reserve = (190.0 - resting).max(60.0);
    let (mut high, mut low, mut moderate, mut total) = (0.0, 0.0, 0.0, 0.0);
    for s in samples {
        let elevation = clamp((s.beats_per_minute - resting) / reserve, 0.0, 1.0);
        total += elevation;
        if elevation < 0.1 {
            low += 1.0
        } else if elevation < 0.3 {
            moderate += 1.0
        } else {
            high += 1.0
        }
    }
    let first = samples.first()?.timestamp;
    let last = samples.last()?.timestamp;
    let elapsed = ((last - first).num_milliseconds() as f64 / 60_000.0).max(1.0);
    let n = samples.len() as f64;
    let minutes = |c: f64| js_round(c / n * elapsed);
    Some(StressReading {
        level: clamp(total / n * 220.0, 0.0, 100.0),
        high_minutes: minutes(high),
        low_minutes: minutes(low),
        average_minutes: minutes(moderate),
    })
}

/// Recovery drawn down by effort spent and time awake.
pub fn energy_score(recovery: Option<f64>, effort: f64, night: Option<&SleepSession>) -> Option<f64> {
    let recovery = recovery?;
    let now = Utc::now();
    let hours_awake = match night {
        Some(n) => ((now - n.end_date).num_milliseconds() as f64 / 3_600_000.0).max(0.0),
        None => local_hour(now) as f64,
    };
    Some(clamp(recovery - effort * 0.35 - hours_awake * 1.5, 0.0, 100.0))
}

pub fn compute_scores(
    day: &DailySummary,
    history: &[DailySummary],
    night: Option<&SleepSession>,
    samples: &[HeartRateSample],
    goals: &Goals,
) -> DailyScores {
    let sleep = night.map(|n| sleep_score(n, goals.sleep_minutes));
    let effort = effort_score(day, history, goals);
    let recovery = recovery_score(day, history, sleep);
    DailyScores {
        effort,
        recovery,
        sleep,
        stress: stress_reading(samples, day.resting_heart_rate),
        energy: energy_score(recovery, effort, night),
    }
}
