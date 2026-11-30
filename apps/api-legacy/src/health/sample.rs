//! A deterministic month of generated readings — Lumen's "Explore with
//! sample data", seeded identically.

use chrono::{DateTime, Duration, NaiveTime, Utc};

use super::models::*;
use super::time::{add_days, from_local, is_weekend, js_round, local_date, start_of_day};

struct Gen(u64);

impl Gen {
    fn new(seed: u64) -> Self {
        Self(if seed == 0 { 0x9e3779b97f4a7c15 } else { seed })
    }
    fn next(&mut self) -> u64 {
        let mut s = self.0;
        s ^= s << 13;
        s ^= s >> 7;
        s ^= s << 17;
        self.0 = s;
        s
    }
    fn unit(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }
    fn int(&mut self, lo: i64, hi: i64) -> f64 {
        (lo as f64) + (self.unit() * ((hi - lo + 1) as f64)).floor()
    }
    fn double(&mut self, lo: f64, hi: f64) -> f64 {
        lo + self.unit() * (hi - lo)
    }
}

fn at(day: DateTime<Utc>, h: u32, m: u32) -> DateTime<Utc> {
    from_local(local_date(day).and_time(NaiveTime::from_hms_opt(h, m, 0).unwrap()))
}

pub fn generate(days: i64, now: DateTime<Utc>) -> HealthSnapshot {
    let mut g = Gen::new(42);
    let today = start_of_day(now);
    let (mut summaries, mut nights, mut workouts) = (vec![], vec![], vec![]);

    for offset in 0..days {
        let day = add_days(today, -offset);
        let steps = if is_weekend(day) { g.int(4_000, 9_000) } else { g.int(7_000, 14_500) };
        let zone = g.int(8, 48);
        let resting = g.int(51, 61);
        let min_hr = resting - g.int(3, 7);
        let max_hr = 110.0 + g.int(0, 52);
        let avg_hr = resting + g.int(8, 20);
        let spo2 = g.double(94.5, 98.5);
        let hrv = g.double(42.0, 88.0);
        let resp = g.double(14.2, 18.6);
        let skin = g.double(33.4, 34.6);
        summaries.push(DailySummary {
            day,
            steps: if offset == 0 { (steps * 0.62).trunc() } else { steps },
            distance_meters: steps * 0.72,
            active_zone_minutes: if offset == 0 { (zone / 2.0).trunc() } else { zone },
            active_energy_kilocalories: steps * 0.045,
            total_energy_kilocalories: 1_650.0 + steps * 0.05,
            resting_heart_rate: Some(resting),
            minimum_heart_rate: Some(min_hr),
            maximum_heart_rate: Some(max_hr),
            average_heart_rate: Some(avg_hr),
            average_oxygen_saturation: Some(spo2),
            heart_rate_variability_milliseconds: Some(hrv),
            respiratory_rate: Some(resp),
            skin_temperature_celsius: Some(skin),
            skin_temperature_baseline_celsius: Some(34.0),
            moderate_zone_minutes: None,
            vigorous_zone_minutes: None,
            updated_at: now,
        });
        nights.push(night(day, &mut g));
        if zone > 20.0 {
            workouts.push(workout(day, zone, resting, &mut g));
        }
    }

    HealthSnapshot {
        summaries,
        nights,
        workouts,
        samples: heart_rate(&mut g, now),
        devices: vec![PairedDevice {
            identifier: "preview-fitbit-air".into(),
            display_name: "Fitbit Air".into(),
            model_name: Some("Fitbit Air".into()),
            device_type: Some("TRACKER".into()),
        }],
        partial_failures: vec![],
        synced_at: now,
        demo: true,
        vo2_max: vec![],
        body: vec![],
    }
    .with_extras(days, now)
}

impl HealthSnapshot {
    /// Zone split, VO₂ max and scale readings for the demo, from their own
    /// seed so the Lumen-identical sequence above is not disturbed.
    fn with_extras(mut self, days: i64, now: DateTime<Utc>) -> Self {
        let mut g = Gen::new(7);
        for s in self.summaries.iter_mut() {
            let vigorous = (s.active_zone_minutes * g.double(0.08, 0.22)).round();
            s.vigorous_zone_minutes = Some(vigorous);
            s.moderate_zone_minutes = Some((s.active_zone_minutes - 2.0 * vigorous).max(0.0));
        }
        let today = start_of_day(now);
        for offset in 0..days {
            self.vo2_max.push(DatedValue { date: add_days(today, -offset), value: (g.double(44.5, 47.5) * 10.0).round() / 10.0 });
            if offset % 4 == 0 {
                self.body.push(BodySample {
                    time: add_days(today, -offset) + Duration::hours(7),
                    weight_kg: Some((g.double(75.2, 76.8) * 10.0).round() / 10.0),
                    body_fat_percent: Some((g.double(16.0, 18.5) * 10.0).round() / 10.0),
                });
            }
        }
        self
    }
}

const TYPES: [&str; 5] = ["RUNNING", "CYCLING", "WALKING", "STRENGTH_TRAINING", "HIGH_INTENSITY_INTERVAL_TRAINING"];

fn workout(day: DateTime<Utc>, zone: f64, resting: f64, g: &mut Gen) -> Workout {
    let kind = TYPES[g.int(0, TYPES.len() as i64 - 1) as usize];
    let minutes = js_round(zone * g.double(1.1, 1.9));
    let h = g.int(7, 19) as u32;
    let m = g.int(0, 55) as u32;
    let start = at(day, h, m);
    let end = start + Duration::milliseconds((minutes * 60_000.0) as i64);
    let pace = match kind {
        "RUNNING" => g.double(300.0, 390.0),
        "WALKING" => g.double(600.0, 780.0),
        _ => g.double(105.0, 150.0),
    };
    let distance = matches!(kind, "RUNNING" | "CYCLING" | "WALKING").then(|| (minutes * 60.0 * 1000.0) / pace);
    let average = resting + g.int(40, 70);
    let maximum = average + g.int(8, 24);
    let active = js_round(minutes * 60.0 * g.double(0.88, 0.99));
    let kcal = minutes * g.double(7.0, 12.0);
    let steps = matches!(kind, "RUNNING" | "WALKING").then(|| js_round(distance.unwrap_or(0.0) * 1.35));
    let zones = HeartRateZones {
        light: js_round(minutes * 60.0 * g.double(0.3, 0.5)),
        moderate: js_round(minutes * 60.0 * g.double(0.2, 0.4)),
        vigorous: js_round(minutes * 60.0 * g.double(0.05, 0.25)),
        peak: js_round(minutes * 60.0 * g.double(0.0, 0.1)),
    };
    let heart_rate = workout_hr(start, minutes, average, maximum, g);
    Workout {
        identifier: format!("preview-exercise-{}", start.timestamp()),
        start_date: start,
        end_date: end,
        activity_type: Some(kind.into()),
        display_name: None,
        active_seconds: Some(active),
        distance_meters: distance,
        kilocalories: Some(kcal),
        steps,
        average_heart_rate: Some(average),
        maximum_heart_rate: Some(maximum),
        zones: Some(zones),
        heart_rate,
    }
}

fn workout_hr(start: DateTime<Utc>, minutes: f64, average: f64, maximum: f64, g: &mut Gen) -> Vec<HeartRateSample> {
    let mut out = vec![];
    let mut bpm = average - 25.0;
    let n = minutes as i64;
    for minute in 0..n {
        let progress = minute as f64 / ((minutes - 1.0).max(1.0));
        let target = if progress < 0.2 {
            average - 20.0 + progress * 100.0
        } else if progress > 0.7 {
            average + (maximum - average) * ((progress - 0.7) / 0.3)
        } else {
            average
        };
        bpm += (target - bpm) * 0.35 + g.double(-3.0, 3.0);
        out.push(HeartRateSample {
            timestamp: start + Duration::minutes(minute),
            beats_per_minute: js_round(bpm.max(55.0).min(maximum + 4.0)),
        });
    }
    out
}

fn night(day: DateTime<Utc>, g: &mut Gen) -> SleepSession {
    let wake = at(day, 7, g.int(0, 45) as u32);
    let total = g.int(380, 500);
    let start = wake - Duration::minutes((total + 25.0) as i64);
    let composition = [
        (SleepStageKind::Light, 0.52),
        (SleepStageKind::Deep, 0.18),
        (SleepStageKind::Rem, 0.22),
        (SleepStageKind::Awake, 0.08),
    ];
    let mut cursor = start;
    let mut stages = vec![];
    for (kind, share) in composition {
        let blocks = if kind == SleepStageKind::Awake { 3 } else { 4 };
        let block_minutes = ((total * share) / blocks as f64).trunc() as i64;
        for _ in 0..blocks {
            let end = cursor + Duration::minutes(block_minutes);
            stages.push(SleepStage { start_date: cursor, end_date: end, kind });
            cursor = end;
        }
    }
    stages.sort_by_key(|s| s.start_date);
    let awake: f64 = stages
        .iter()
        .filter(|s| s.kind == SleepStageKind::Awake)
        .map(|s| ((s.end_date - s.start_date).num_milliseconds() as f64 / 60_000.0).trunc())
        .sum();
    SleepSession {
        identifier: format!("preview-{}", start.timestamp()),
        start_date: start,
        end_date: wake,
        minutes_asleep: total - awake,
        minutes_awake: awake,
        stages,
    }
}

fn heart_rate(g: &mut Gen, now: DateTime<Utc>) -> Vec<HeartRateSample> {
    let start = start_of_day(now);
    let elapsed = (now - start).num_minutes();
    if elapsed <= 10 {
        return vec![];
    }
    let mut out = vec![];
    let mut bpm = 58.0;
    let mut minute = 0;
    while minute < elapsed {
        let baseline = if minute < 420 { 56.0 } else { 74.0 };
        bpm += (baseline - bpm) * 0.15 + g.double(-4.0, 4.5);
        bpm = bpm.max(46.0).min(148.0);
        out.push(HeartRateSample { timestamp: start + Duration::minutes(minute), beats_per_minute: js_round(bpm) });
        minute += 5;
    }
    out
}
