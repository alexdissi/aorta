use std::collections::BTreeMap;

use chrono::{DateTime, Datelike, Duration, NaiveDate, Timelike, Utc, Weekday};
use serde_json::{json, Value};

use crate::config::Goals;
use crate::data::History;
use crate::health::age::{self, Inputs, Sex};
use crate::health::models::{
    night_day, skin_temperature_deviation, sleep_efficiency, stage_minutes, workout_minutes, workout_pace, workout_title, DailySummary,
    SleepSession, SleepStageKind,
};
use crate::health::scores::{compute_scores, effort_score, recovery_score, sleep_score, stress_band};
use crate::health::time::{local, local_date, midnight, zoned_iso};

pub const HISTORY_DAYS: i64 = 240;
const BASELINE_DAYS: i64 = 60;
const SCORE_HISTORY_DAYS: i64 = 30;

pub struct Profile {
    pub birth: Option<NaiveDate>,
    pub sex: Option<String>,
}

fn r1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

fn o1(v: Option<f64>) -> Value {
    v.filter(|x| x.is_finite()).map(|x| json!(r1(x))).unwrap_or(Value::Null)
}

fn ymd(d: NaiveDate) -> String {
    d.format("%Y-%m-%d").to_string()
}

#[derive(Clone, Copy)]
struct Stats {
    mean: f64,
    sd: f64,
    n: usize,
}

fn stats(values: &[f64]) -> Option<Stats> {
    if values.len() < 2 {
        return None;
    }
    let n = values.len() as f64;
    let mean = values.iter().sum::<f64>() / n;
    let sd = (values.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / (n - 1.0)).sqrt();
    Some(Stats { mean, sd, n: values.len() })
}

fn mean(values: &[f64]) -> Option<f64> {
    (!values.is_empty()).then(|| values.iter().sum::<f64>() / values.len() as f64)
}

fn z(value: f64, s: Option<Stats>) -> Option<f64> {
    let s = s?;
    (s.n >= 7 && s.sd > 0.0).then(|| (value - s.mean) / s.sd)
}

fn clock_from_noon(t: DateTime<Utc>) -> f64 {
    let l = local(t);
    let m = (l.hour() * 60 + l.minute()) as f64;
    (m - 720.0).rem_euclid(1440.0)
}

fn clock_label(from_noon: f64) -> String {
    let m = (from_noon.round() as i64 + 720).rem_euclid(1440);
    format!("{:02}:{:02}", m / 60, m % 60)
}

#[derive(Clone, Copy, Default)]
struct DayScore {
    effort: Option<f64>,
    recovery: Option<f64>,
    sleep: Option<f64>,
}

struct Ctx<'a> {
    goals: &'a Goals,
    today: NaiveDate,
    days: BTreeMap<NaiveDate, &'a DailySummary>,
    nights: BTreeMap<NaiveDate, &'a SleepSession>,
    scores: BTreeMap<NaiveDate, DayScore>,
}

impl<'a> Ctx<'a> {
    fn new(h: &'a History, goals: &'a Goals, now: DateTime<Utc>) -> Self {
        let days: BTreeMap<NaiveDate, &DailySummary> = h.summaries.iter().map(|s| (local_date(s.day), s)).collect();
        let mut nights: BTreeMap<NaiveDate, &SleepSession> = BTreeMap::new();
        for n in &h.nights {
            let d = local_date(night_day(n));
            match nights.get(&d) {
                Some(cur) if cur.minutes_asleep >= n.minutes_asleep => {}
                _ => {
                    nights.insert(d, n);
                }
            }
        }
        let mut ctx = Ctx { goals, today: local_date(now), days, nights, scores: BTreeMap::new() };
        let dates: Vec<NaiveDate> = ctx.days.keys().copied().collect();
        for d in dates {
            let s = ctx.score_for(d);
            ctx.scores.insert(d, s);
        }
        ctx
    }

    fn prior(&self, d: NaiveDate, span: i64) -> Vec<DailySummary> {
        self.days.range(d - Duration::days(span)..d).rev().map(|(_, s)| (*s).clone()).collect()
    }

    fn score_for(&self, d: NaiveDate) -> DayScore {
        let Some(day) = self.days.get(&d) else { return DayScore::default() };
        let history = self.prior(d, SCORE_HISTORY_DAYS);
        let sleep = self.nights.get(&d).map(|n| sleep_score(n, self.goals.sleep_minutes));
        DayScore {
            effort: Some(effort_score(day, &history, self.goals)),
            recovery: recovery_score(day, &history, sleep),
            sleep,
        }
    }

    fn baseline(&self, d: NaiveDate, read: impl Fn(&DailySummary) -> Option<f64>) -> Option<Stats> {
        let v: Vec<f64> = self.days.range(d - Duration::days(BASELINE_DAYS)..d).filter_map(|(_, s)| read(s)).collect();
        stats(&v)
    }

    fn window(&self, end: NaiveDate, span: i64) -> impl Iterator<Item = NaiveDate> {
        (0..span).rev().map(move |i| end - Duration::days(i))
    }

    fn values(&self, end: NaiveDate, span: i64, read: impl Fn(&DailySummary) -> Option<f64>) -> Vec<f64> {
        self.window(end, span).filter_map(|d| self.days.get(&d).and_then(|s| read(s))).collect()
    }

    fn reference_day(&self, wanted: Option<NaiveDate>) -> Option<NaiveDate> {
        if let Some(w) = wanted.filter(|w| self.days.contains_key(w)) {
            return Some(w);
        }
        if self.days.contains_key(&self.today) {
            Some(self.today)
        } else {
            self.days.keys().next_back().copied()
        }
    }
}

type Reader = fn(&DailySummary) -> Option<f64>;

const HRV: Reader = |s| s.heart_rate_variability_milliseconds;
const RHR: Reader = |s| s.resting_heart_rate;
const RESP: Reader = |s| s.respiratory_rate;
const SPO2: Reader = |s| s.average_oxygen_saturation;
const TEMP: Reader = skin_temperature_deviation;
const STEPS: Reader = |s| (s.steps > 0.0).then_some(s.steps);
const AZM: Reader = |s| Some(s.active_zone_minutes);

pub fn build(h: &History, goals: &Goals, profile: &Profile, range: i64, date: Option<NaiveDate>, now: DateTime<Utc>) -> Value {
    let ctx = Ctx::new(h, goals, now);
    let Some(ref_day) = ctx.reference_day(date) else {
        return json!({ "empty": true });
    };

    json!({
        "empty": false,
        "range": range,
        "date": ymd(ref_day),
        "latest": ctx.days.keys().next_back().map(|d| ymd(*d)),
        "strip": strip(&ctx, range),
        "today": today_block(&ctx, h, ref_day),
        "signals": signals(&ctx, ref_day),
        "sleep": sleep_block(&ctx, ref_day, range),
        "trends": trends(&ctx, ref_day, range),
        "load": load_block(&ctx, ref_day, range),
        "workouts": workouts(h, ref_day, range),
        "patterns": patterns(&ctx),
        "age": age_block(h, profile, now, range),
        "goals": { "steps": goals.steps, "zoneMinutes": goals.zone_minutes, "sleepMinutes": goals.sleep_minutes },
        "coverage": { "days": ctx.days.len(), "nights": ctx.nights.len(), "first": ctx.days.keys().next().map(|d| ymd(*d)) },
    })
}

fn verdict(recovery: Option<f64>) -> (&'static str, [f64; 2]) {
    match recovery {
        Some(r) if r >= 67.0 => ("push", [65.0, 90.0]),
        Some(r) if r >= 34.0 => ("maintain", [40.0, 65.0]),
        Some(_) => ("recover", [10.0, 35.0]),
        None => ("unknown", [30.0, 60.0]),
    }
}

fn driver(key: &str, value: Option<f64>, base: Option<Stats>, higher_is_better: Option<bool>, unit: &str) -> Value {
    let zv = value.and_then(|v| z(v, base));
    let tone = match (zv, higher_is_better) {
        (Some(z), Some(up)) => {
            let good = if up { z } else { -z };
            if good >= 0.5 {
                "good"
            } else if good <= -1.0 {
                "bad"
            } else if good <= -0.5 {
                "warn"
            } else {
                "neutral"
            }
        }
        (Some(z), None) => {
            if z.abs() >= 1.5 {
                "bad"
            } else if z.abs() >= 1.0 {
                "warn"
            } else {
                "neutral"
            }
        }
        _ => "neutral",
    };
    json!({
        "key": key,
        "value": o1(value),
        "unit": unit,
        "baseline": o1(base.map(|b| b.mean)),
        "delta": o1(value.zip(base).map(|(v, b)| v - b.mean)),
        "deltaPct": o1(value.zip(base).filter(|(_, b)| b.mean.abs() > 1.0).map(|(v, b)| (v - b.mean) / b.mean * 100.0)),
        "z": o1(zv),
        "tone": tone,
    })
}

fn today_block(ctx: &Ctx, h: &History, d: NaiveDate) -> Value {
    let day = ctx.days[&d];
    let history = ctx.prior(d, SCORE_HISTORY_DAYS);
    let night = ctx.nights.get(&d).copied();
    let samples = if d == ctx.today { h.samples.as_slice() } else { &[] };
    let s = compute_scores(day, &history, night, samples, ctx.goals);
    let (verdict_key, target) = verdict(s.recovery);

    let temp_base = {
        let v: Vec<f64> = ctx.values(d - Duration::days(1), BASELINE_DAYS, TEMP);
        stats(&v)
    };

    json!({
        "date": ymd(d),
        "isToday": d == ctx.today,
        "scores": {
            "recovery": o1(s.recovery),
            "sleep": o1(s.sleep),
            "effort": o1(Some(s.effort)),
            "energy": o1(s.energy),
            "stress": s.stress.as_ref().map(|st| json!({ "level": r1(st.level), "band": stress_band(st) })),
        },
        "verdict": verdict_key,
        "effortTarget": target,
        "drivers": [
            driver("hrv", day.heart_rate_variability_milliseconds, ctx.baseline(d, HRV), Some(true), "ms"),
            driver("rhr", day.resting_heart_rate, ctx.baseline(d, RHR), Some(false), "bpm"),
            json!({
                "key": "sleep",
                "value": o1(night.map(|n| n.minutes_asleep)),
                "unit": "min",
                "baseline": ctx.goals.sleep_minutes,
                "delta": o1(night.map(|n| n.minutes_asleep - ctx.goals.sleep_minutes)),
                "tone": match night.map(|n| n.minutes_asleep / ctx.goals.sleep_minutes) {
                    Some(r) if r >= 0.95 => "good",
                    Some(r) if r >= 0.8 => "neutral",
                    Some(r) if r >= 0.65 => "warn",
                    Some(_) => "bad",
                    None => "neutral",
                },
            }),
            driver("resp", day.respiratory_rate, ctx.baseline(d, RESP), None, "rpm"),
            driver("temp", skin_temperature_deviation(day), temp_base, None, "°C"),
        ],
        "totals": {
            "steps": r1(day.steps),
            "zoneMinutes": r1(day.active_zone_minutes),
            "activeKcal": r1(day.active_energy_kilocalories),
            "distanceKm": r1(day.distance_meters / 1000.0),
        },
    })
}

fn sleep_debt(ctx: &Ctx, d: NaiveDate, span: i64) -> (f64, usize) {
    let mut debt = 0.0;
    let mut n = 0;
    for day in ctx.window(d, span) {
        if let Some(night) = ctx.nights.get(&day) {
            debt += (ctx.goals.sleep_minutes - night.minutes_asleep).max(0.0);
            n += 1;
        }
    }
    (debt, n)
}

fn strip(ctx: &Ctx, range: i64) -> Value {
    let end = ctx.days.keys().next_back().copied().unwrap_or(ctx.today).max(ctx.today);
    Value::Array(
        ctx.window(end, range.max(7))
            .map(|day| {
                let sc = ctx.scores.get(&day).copied().unwrap_or_default();
                json!({
                    "date": ymd(day),
                    "recovery": o1(sc.recovery),
                    "sleep": o1(sc.sleep),
                    "effort": o1(sc.effort),
                    "asleep": o1(ctx.nights.get(&day).map(|n| n.minutes_asleep)),
                    "hasData": ctx.days.contains_key(&day),
                })
            })
            .collect(),
    )
}

fn range_of(values: &[f64]) -> Value {
    match stats(values).filter(|s| s.n >= 5) {
        Some(s) => json!([r1((s.mean - s.sd).max(0.0)), r1(s.mean + s.sd)]),
        None => Value::Null,
    }
}

fn clock_status(value: f64, history: &[f64]) -> &'static str {
    match stats(history).filter(|s| s.n >= 5) {
        Some(s) if value > s.mean + s.sd.max(20.0) => "later",
        Some(s) if value < s.mean - s.sd.max(20.0) => "earlier",
        Some(_) => "usual",
        None => "unknown",
    }
}

fn sleep_block(ctx: &Ctx, d: NaiveDate, range: i64) -> Value {
    let last = ctx.nights.get(&d).copied();
    let recent: Vec<&SleepSession> = ctx.window(d, 14).filter_map(|day| ctx.nights.get(&day).copied()).collect();
    let prior: Vec<&SleepSession> = ctx.window(d - Duration::days(1), 30).filter_map(|day| ctx.nights.get(&day).copied()).collect();
    let stage_range = |k: SleepStageKind| range_of(&prior.iter().map(|n| stage_minutes(n, k)).filter(|m| *m > 0.0).collect::<Vec<_>>());
    let prior_beds: Vec<f64> = prior.iter().map(|n| clock_from_noon(n.start_date)).collect();
    let prior_wakes: Vec<f64> = prior.iter().map(|n| clock_from_noon(n.end_date)).collect();
    let bank: f64 = ctx.window(d, 14).filter_map(|day| ctx.nights.get(&day)).map(|n| n.minutes_asleep - ctx.goals.sleep_minutes).sum();
    let beds: Vec<f64> = recent.iter().map(|n| clock_from_noon(n.start_date)).collect();
    let wakes: Vec<f64> = recent.iter().map(|n| clock_from_noon(n.end_date)).collect();
    let awake: Vec<f64> = recent.iter().map(|n| n.minutes_awake).collect();
    let (debt, debt_nights) = sleep_debt(ctx, d, 7);

    let suggested = mean(&wakes).map(|wake| {
        let need = ctx.goals.sleep_minutes + (debt / 4.0).min(60.0) + mean(&awake).unwrap_or(30.0);
        clock_label(wake - need)
    });

    let nights: Vec<Value> = ctx
        .window(d, range)
        .map(|day| match ctx.nights.get(&day) {
            Some(n) => json!({
                "date": ymd(day),
                "asleep": r1(n.minutes_asleep),
                "awake": r1(n.minutes_awake),
                "deep": stage_minutes(n, SleepStageKind::Deep),
                "rem": stage_minutes(n, SleepStageKind::Rem),
                "light": stage_minutes(n, SleepStageKind::Light),
                "efficiency": r1(sleep_efficiency(n) * 100.0),
                "score": o1(Some(sleep_score(n, ctx.goals.sleep_minutes))),
                "bed": clock_label(clock_from_noon(n.start_date)),
                "wake": clock_label(clock_from_noon(n.end_date)),
            }),
            None => json!({ "date": ymd(day), "asleep": null }),
        })
        .collect();

    json!({
        "lastNight": last.map(|n| json!({
            "date": ymd(local_date(night_day(n))),
            "start": zoned_iso(n.start_date),
            "end": zoned_iso(n.end_date),
            "asleep": r1(n.minutes_asleep),
            "awake": r1(n.minutes_awake),
            "efficiency": r1(sleep_efficiency(n) * 100.0),
            "score": o1(Some(sleep_score(n, ctx.goals.sleep_minutes))),
            "stageMinutes": {
                "deep": stage_minutes(n, SleepStageKind::Deep),
                "rem": stage_minutes(n, SleepStageKind::Rem),
                "light": stage_minutes(n, SleepStageKind::Light),
                "awake": stage_minutes(n, SleepStageKind::Awake),
            },
            "stages": n.stages.iter().map(|s| json!({ "kind": s.kind.key(), "start": zoned_iso(s.start_date), "end": zoned_iso(s.end_date) })).collect::<Vec<_>>(),
        })),
        "typical": {
            "deep": stage_range(SleepStageKind::Deep),
            "rem": stage_range(SleepStageKind::Rem),
            "light": stage_range(SleepStageKind::Light),
            "awake": range_of(&prior.iter().map(|n| n.minutes_awake).collect::<Vec<_>>()),
            "asleep": range_of(&prior.iter().map(|n| n.minutes_asleep).collect::<Vec<_>>()),
            "efficiency": range_of(&prior.iter().map(|n| sleep_efficiency(n) * 100.0).collect::<Vec<_>>()),
        },
        "bedStatus": last.map(|n| clock_status(clock_from_noon(n.start_date), &prior_beds)),
        "wakeStatus": last.map(|n| clock_status(clock_from_noon(n.end_date), &prior_wakes)),
        "bank14": r1(bank),
        "debt7": r1(debt),
        "debtNights": debt_nights,
        "consistency": o1(stats(&beds).map(|s| s.sd)),
        "avgBed": mean(&beds).map(clock_label),
        "avgWake": mean(&wakes).map(clock_label),
        "avgAsleep": o1(mean(&recent.iter().map(|n| n.minutes_asleep).collect::<Vec<_>>())),
        "suggestedBedtime": suggested,
        "nights": nights,
    })
}

fn trend(ctx: &Ctx, d: NaiveDate, range: i64, key: &str, unit: &str, better: &str, read: Reader) -> Value {
    let base = ctx.baseline(d, read);
    let points: Vec<Value> = ctx.window(d, range).map(|day| json!([ymd(day), o1(ctx.days.get(&day).and_then(|s| read(s)))])).collect();
    let last7 = mean(&ctx.values(d, 7, read));
    let prev7 = mean(&ctx.values(d - Duration::days(7), 7, read));
    let latest = ctx.days.range(..=d).rev().find_map(|(_, s)| read(s));
    json!({
        "key": key,
        "unit": unit,
        "better": better,
        "points": points,
        "mean": o1(base.map(|b| b.mean)),
        "lo": o1(base.map(|b| b.mean - b.sd)),
        "hi": o1(base.map(|b| b.mean + b.sd)),
        "latest": o1(latest),
        "last7": o1(last7),
        "prev7": o1(prev7),
    })
}

fn trends(ctx: &Ctx, d: NaiveDate, range: i64) -> Value {
    json!([
        trend(ctx, d, range, "hrv", "ms", "up", HRV),
        trend(ctx, d, range, "rhr", "bpm", "down", RHR),
        trend(ctx, d, range, "resp", "rpm", "stable", RESP),
        trend(ctx, d, range, "spo2", "%", "up", SPO2),
        trend(ctx, d, range, "temp", "°C", "stable", TEMP),
    ])
}

fn efforts(ctx: &Ctx, end: NaiveDate, span: i64) -> Vec<f64> {
    ctx.window(end, span).map(|day| ctx.scores.get(&day).and_then(|s| s.effort).unwrap_or(0.0)).collect()
}

fn acwr(ctx: &Ctx, d: NaiveDate) -> (Option<f64>, f64, f64) {
    let acute = mean(&efforts(ctx, d, 7)).unwrap_or(0.0);
    let chronic = mean(&efforts(ctx, d, 28)).unwrap_or(0.0);
    let enough = ctx.window(d, 28).filter(|day| ctx.days.contains_key(day)).count() >= 21;
    ((enough && chronic > 5.0).then(|| acute / chronic), acute, chronic)
}

fn load_block(ctx: &Ctx, d: NaiveDate, range: i64) -> Value {
    let days: Vec<Value> = ctx
        .window(d, range)
        .map(|day| {
            let s = ctx.days.get(&day);
            let sc = ctx.scores.get(&day).copied().unwrap_or_default();
            json!({
                "date": ymd(day),
                "effort": o1(sc.effort),
                "recovery": o1(sc.recovery),
                "sleep": o1(sc.sleep),
                "steps": o1(s.map(|s| s.steps)),
                "azm": o1(s.map(|s| s.active_zone_minutes)),
                "kcal": o1(s.map(|s| s.active_energy_kilocalories)),
            })
        })
        .collect();
    let (ratio, acute, chronic) = acwr(ctx, d);
    let week_start = d - Duration::days(d.weekday().num_days_from_monday() as i64);
    let week_azm: f64 = ctx.days.range(week_start..=d).map(|(_, s)| s.active_zone_minutes).sum();
    let recoveries: Vec<f64> = ctx.window(d, range).filter_map(|day| ctx.scores.get(&day).and_then(|s| s.recovery)).collect();
    json!({
        "days": days,
        "acwr": o1(ratio),
        "acute": r1(acute),
        "chronic": r1(chronic),
        "weekAzm": r1(week_azm),
        "weekAzmGoal": r1(ctx.goals.zone_minutes * 7.0),
        "weekDaysElapsed": d.weekday().num_days_from_monday() + 1,
        "steps7": o1(mean(&ctx.values(d, 7, STEPS))),
        "azm7": o1(mean(&ctx.values(d, 7, AZM))),
        "recoveryAvg": o1(mean(&recoveries)),
        "greenDays": recoveries.iter().filter(|r| **r >= 67.0).count(),
        "redDays": recoveries.iter().filter(|r| **r < 34.0).count(),
    })
}

fn workouts(h: &History, d: NaiveDate, range: i64) -> Value {
    let since = midnight(d - Duration::days(range - 1));
    let list: Vec<Value> = h
        .workouts
        .iter()
        .filter(|w| w.start_date >= since)
        .take(12)
        .map(|w| {
            json!({
                "id": w.identifier,
                "title": workout_title(w),
                "type": w.activity_type,
                "start": zoned_iso(w.start_date),
                "minutes": workout_minutes(w),
                "distanceKm": o1(w.distance_meters.filter(|m| *m >= 100.0).map(|m| m / 1000.0)),
                "pace": workout_pace(w),
                "kcal": o1(w.kilocalories),
                "avgHr": o1(w.average_heart_rate),
                "maxHr": o1(w.maximum_heart_rate),
                "zones": w.zones.as_ref().map(|z| json!({ "light": z.light, "moderate": z.moderate, "vigorous": z.vigorous, "peak": z.peak })),
            })
        })
        .collect();
    let in_range: Vec<_> = h.workouts.iter().filter(|w| w.start_date >= since).collect();
    json!({
        "items": list,
        "count": in_range.len(),
        "minutes": in_range.iter().map(|w| workout_minutes(w)).sum::<f64>(),
    })
}

fn signals(ctx: &Ctx, d: NaiveDate) -> Value {
    let mut out: Vec<(u8, Value)> = vec![];
    let day = ctx.days[&d];

    let rhr_z = day.resting_heart_rate.and_then(|v| z(v, ctx.baseline(d, RHR)));
    let hrv_z = day.heart_rate_variability_milliseconds.and_then(|v| z(v, ctx.baseline(d, HRV)));
    let temp = skin_temperature_deviation(day);
    let resp_z = day.respiratory_rate.and_then(|v| z(v, ctx.baseline(d, RESP)));
    let strain_markers = [rhr_z.is_some_and(|z| z >= 1.5), hrv_z.is_some_and(|z| z <= -1.0), temp.is_some_and(|t| t >= 0.5), resp_z.is_some_and(|z| z >= 1.5)]
        .iter()
        .filter(|b| **b)
        .count();
    if strain_markers >= 2 {
        out.push((0, json!({ "key": "illness", "tone": "bad", "rhrZ": o1(rhr_z), "hrvZ": o1(hrv_z), "temp": o1(temp), "respZ": o1(resp_z), "markers": strain_markers })));
    }

    if let Some(base) = ctx.baseline(d, HRV) {
        let last3: Vec<f64> = ctx.values(d, 3, HRV);
        if last3.len() == 3 && base.n >= 14 && last3.iter().all(|v| *v < base.mean - 0.5 * base.sd) {
            out.push((1, json!({ "key": "hrvDown", "tone": "warn", "avg": o1(mean(&last3)), "baseline": r1(base.mean) })));
        }
        let last7 = ctx.values(d, 7, HRV);
        if let Some(avg) = mean(&last7).filter(|_| last7.len() >= 5 && base.n >= 14) {
            let pct = (avg - base.mean) / base.mean * 100.0;
            if pct >= 8.0 {
                out.push((4, json!({ "key": "hrvUp", "tone": "good", "pct": r1(pct), "avg": r1(avg), "baseline": r1(base.mean) })));
            }
        }
    }

    let (debt, nights) = sleep_debt(ctx, d, 7);
    if nights >= 4 && debt >= 300.0 {
        out.push((1, json!({ "key": "sleepDebt", "tone": "warn", "minutes": r1(debt), "nights": nights })));
    }

    let (ratio, acute, chronic) = acwr(ctx, d);
    if let Some(r) = ratio {
        if r >= 1.5 {
            out.push((2, json!({ "key": "overload", "tone": "warn", "ratio": r1(r), "acute": r1(acute), "chronic": r1(chronic) })));
        } else if r <= 0.7 && chronic >= 25.0 {
            out.push((3, json!({ "key": "detraining", "tone": "info", "ratio": r1(r) })));
        }
    }

    let beds: Vec<f64> = ctx.window(d, 14).filter_map(|day| ctx.nights.get(&day).map(|n| clock_from_noon(n.start_date))).collect();
    if let Some(s) = stats(&beds).filter(|s| s.n >= 7 && s.sd >= 60.0) {
        out.push((3, json!({ "key": "irregular", "tone": "info", "sd": r1(s.sd) })));
    }

    if let Some(spo2) = day.average_oxygen_saturation.filter(|v| *v > 50.0 && *v < 93.0) {
        out.push((1, json!({ "key": "spo2", "tone": "warn", "value": r1(spo2) })));
    }

    out.sort_by_key(|(p, _)| *p);
    Value::Array(out.into_iter().take(4).map(|(_, v)| v).collect())
}

struct Split {
    a: Vec<f64>,
    b: Vec<f64>,
}

impl Split {
    fn new() -> Self {
        Self { a: vec![], b: vec![] }
    }
    fn result(&self, key: &str, unit: &str, min_n: usize, min_rel: f64) -> Option<(f64, Value)> {
        if self.a.len() < min_n || self.b.len() < min_n {
            return None;
        }
        let (ma, mb) = (mean(&self.a)?, mean(&self.b)?);
        let rel = if mb.abs() > 0.0 { (ma - mb) / mb.abs() } else { 0.0 };
        (rel.abs() >= min_rel).then(|| {
            (
                rel.abs(),
                json!({ "key": key, "unit": unit, "a": r1(ma), "b": r1(mb), "nA": self.a.len(), "nB": self.b.len(), "delta": r1(ma - mb), "pct": r1(rel * 100.0) }),
            )
        })
    }
}

fn patterns(ctx: &Ctx) -> Value {
    let mut sleep_hrv = Split::new();
    let mut bed_score = Split::new();
    let mut effort_recovery = Split::new();
    let mut steps_eff = Split::new();
    let mut weekend = Split::new();
    let mut workout_sleep = Split::new();

    for (&d, n) in &ctx.nights {
        let asleep = n.minutes_asleep;
        if let Some(hrv) = ctx.days.get(&d).and_then(|s| s.heart_rate_variability_milliseconds) {
            if asleep >= 420.0 {
                sleep_hrv.a.push(hrv)
            } else if asleep < 390.0 {
                sleep_hrv.b.push(hrv)
            }
        }
        let bed = clock_from_noon(n.start_date);
        let score = sleep_score(n, ctx.goals.sleep_minutes);
        if bed < 660.0 {
            bed_score.a.push(score)
        } else if bed >= 690.0 {
            bed_score.b.push(score)
        }
        let eve = d - Duration::days(1);
        if let Some(prev) = ctx.days.get(&eve) {
            let eff = sleep_efficiency(n) * 100.0;
            if prev.steps >= 9000.0 {
                steps_eff.a.push(eff)
            } else if prev.steps > 0.0 && prev.steps < 6000.0 {
                steps_eff.b.push(eff)
            }
        }
        let mid = (clock_from_noon(n.start_date) + clock_from_noon(n.end_date)) / 2.0;
        if matches!(local(n.end_date).weekday(), Weekday::Sat | Weekday::Sun) {
            weekend.a.push(mid)
        } else {
            weekend.b.push(mid)
        }
    }

    let workout_days: std::collections::BTreeSet<NaiveDate> = ctx.scores.iter().filter(|(_, s)| s.effort.is_some_and(|e| e >= 60.0)).map(|(d, _)| *d).collect();
    for (&d, s) in &ctx.scores {
        let next = d + Duration::days(1);
        let Some(rec) = ctx.scores.get(&next).and_then(|s| s.recovery) else { continue };
        match s.effort {
            Some(e) if e >= 60.0 => effort_recovery.a.push(rec),
            Some(e) if e < 35.0 => effort_recovery.b.push(rec),
            _ => {}
        }
        if let Some(n) = ctx.nights.get(&next) {
            if workout_days.contains(&d) {
                workout_sleep.a.push(n.minutes_asleep)
            } else if s.effort.is_some_and(|e| e < 35.0) {
                workout_sleep.b.push(n.minutes_asleep)
            }
        }
    }

    let mut found: Vec<(f64, Value)> = [
        sleep_hrv.result("sleepHrv", "ms", 4, 0.04),
        bed_score.result("earlyBed", "pts", 4, 0.03),
        effort_recovery.result("effortRecovery", "pts", 4, 0.05),
        steps_eff.result("stepsEfficiency", "%", 4, 0.015),
        workout_sleep.result("activeSleep", "min", 4, 0.04),
    ]
    .into_iter()
    .flatten()
    .collect();

    if weekend.a.len() >= 3 && weekend.b.len() >= 6 {
        if let (Some(a), Some(b)) = (mean(&weekend.a), mean(&weekend.b)) {
            if (a - b).abs() >= 30.0 {
                found.push((
                    ((a - b).abs() / 60.0).min(1.0),
                    json!({ "key": "socialJetlag", "unit": "min", "a": r1(a), "b": r1(b), "nA": weekend.a.len(), "nB": weekend.b.len(), "delta": r1(a - b), "pct": null }),
                ));
            }
        }
    }

    found.sort_by(|x, y| y.0.partial_cmp(&x.0).unwrap_or(std::cmp::Ordering::Equal));
    Value::Array(found.into_iter().take(4).map(|(_, v)| v).collect())
}

fn age_block(h: &History, profile: &Profile, now: DateTime<Utc>, range: i64) -> Value {
    let Some(birth) = profile.birth else {
        return json!({ "status": "needsBirthDate" });
    };
    let sex = profile.sex.as_deref().and_then(Sex::parse);
    let inputs = Inputs { summaries: &h.summaries, nights: &h.nights, vo2: &h.vo2, body: &h.body };
    let today = local_date(now);
    let Some(cha) = age::compute(birth, sex, &inputs, today) else {
        return json!({ "status": "notEnoughData" });
    };
    let previous = age::compute(birth, sex, &inputs, today - Duration::days(age::WINDOW_DAYS));
    let change = previous.as_ref().map(|p| cha.delta - p.delta);
    let span = range.clamp(7, 90);
    let step = (span / 30).max(1);
    let history: Vec<Value> = (0..span)
        .rev()
        .step_by(step as usize)
        .map(|back| {
            let day = today - Duration::days(back);
            json!([ymd(day), age::compute(birth, sex, &inputs, day).map(|a| r1(a.health_age))])
        })
        .collect();
    json!({
        "status": "ok",
        "chronological": r1(cha.chronological),
        "biological": r1(cha.health_age),
        "delta": r1(cha.delta),
        "change": o1(change),
        "trend": change.map(age::trend_label),
        "validWeeks": cha.valid_weeks,
        "sex": sex.map(|s| s.key()),
        "history": history,
        "factors": cha.domains.iter().map(|d| json!({
            "key": d.key,
            "core": d.core,
            "measured": d.measured(),
            "value": o1(d.value),
            "expected": o1(d.expected),
            "weight": d.weight,
            "hazardRatio": (d.hazard_ratio() * 100.0).round() / 100.0,
            "years": r1(d.years),
        })).collect::<Vec<_>>(),
    })
}
