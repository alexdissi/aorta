//! The remote MCP endpoint — Streamable HTTP, stateless: every POST is a
//! self-contained JSON-RPC exchange answered with plain JSON. The connector
//! URL carries the token (`/api/mcp?token=…`) because claude.ai custom
//! connectors cannot send headers; `Authorization: Bearer` works too.
//!
//! Five read-only tools, ported one for one from Lumen's `mcp/tools.ts`.

use serde_json::{json, Map, Value};

use crate::config;
use crate::health::models::*;
use crate::health::scores::*;
use crate::health::time::{clamp, is_same_day, js_round, num, tz, zoned_day, zoned_iso};
use crate::store::Session;
use crate::web::AppState;

/// `serverInfo.icons` arrived in 2025-11-25, so it is offered first.
const PROTOCOL_VERSIONS: [&str; 4] = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

/// The mark inlined, so a client can draw it without fetching anything.
fn inline_icon() -> String {
    use base64::Engine;
    static PNG: &[u8] = include_bytes!("../assets/icon-96.png");
    format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(PNG))
}

pub fn server_info() -> Value {
    let origin = &config::get().app_url;
    json!({
        "name": "aorta",
        "title": "Aorta",
        "version": env!("CARGO_PKG_VERSION"),
        "websiteUrl": origin,
        "description": "Recovery, sleep, strain and heart metrics from your Google Health data, scored the Lumen way.",
        "icons": [
            { "src": inline_icon(), "mimeType": "image/png", "sizes": ["96x96"] },
            { "src": format!("{origin}/icon.svg"), "mimeType": "image/svg+xml", "sizes": ["any"] },
            { "src": format!("{origin}/icon.png"), "mimeType": "image/png", "sizes": ["192x192"] },
            { "src": format!("{origin}/icon-512.png"), "mimeType": "image/png", "sizes": ["512x512"] },
            { "src": format!("{origin}/favicon.ico"), "mimeType": "image/x-icon", "sizes": ["48x48"] }
        ]
    })
}

fn days_schema() -> Value {
    json!({
        "type": "object",
        "properties": { "days": { "type": "integer", "minimum": 7, "maximum": 90, "default": 30,
            "description": "How many days of history to sync (7–90)." } },
        "additionalProperties": false
    })
}

fn age_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "birthDate": { "type": "string", "pattern": "^\\d{4}-\\d{2}-\\d{2}$",
                "description": "Birth date YYYY-MM-DD. Optional when it is saved on the Aorta page." },
            "sex": { "type": "string", "enum": ["male", "female"],
                "description": "Used for VO₂ max and body-fat norms. Optional when saved on the Aorta page." }
        },
        "additionalProperties": false
    })
}

struct Tool {
    name: &'static str,
    title: &'static str,
    description: &'static str,
}

const TOOLS: [Tool; 6] = [
    Tool {
        name: "get_health_summary",
        title: "Today's health summary",
        description: "The state of the wearer right now: today's scores (recovery, sleep, effort, energy, stress — computed by Aorta, not measured), last night's sleep, today's activity totals, and the latest overnight vitals. Start here for questions like 'how am I doing' or 'how recovered am I'.",
    },
    Tool {
        name: "get_daily_summaries",
        title: "Daily summaries",
        description: "One row per day, newest first: steps, active zone minutes, distance, energy, resting heart rate, HRV, respiratory rate, blood oxygen and skin temperature deviation. Use for trends and comparisons across days.",
    },
    Tool {
        name: "get_sleep_nights",
        title: "Sleep nights",
        description: "Every recorded night, newest first: times, minutes asleep and awake, efficiency, the sleep score, and minutes per stage (deep, REM, light, awake).",
    },
    Tool {
        name: "get_workouts",
        title: "Workouts",
        description: "Recorded exercise sessions, newest first: type, times, duration, distance, pace, heart rate, energy and steps. Fields a session did not record are null.",
    },
    Tool {
        name: "get_score_history",
        title: "Score history",
        description: "Recovery, sleep and effort scores recomputed for each day in the window, newest first — the same definitions as today's numbers, so day-to-day movement is comparable. Use for 'has my recovery improved this month'.",
    },
    Tool {
        name: "get_biological_age",
        title: "Aorta Age (Coachable Health Age)",
        description: "The wearer's health age: Coachable Health Age (Google Research, arXiv:2611.08568), computed by Aorta over the last 90 days from resting heart rate, daily steps, main-sleep duration and weekly Active Zone Minutes, plus VO2 max (vs FRIEND expected) and sleep-midpoint regularity when measured. Returns health age vs real age, years gained or lost per domain with its adjusted hazard ratio, and the change vs the previous 90 days. Needs birth date (and sex for VO2 max): saved on the Aorta page, or pass birthDate (YYYY-MM-DD) and sex (male/female). Use for 'how old is my body', 'what ages me', 'how do I get younger'.",
    },
];

fn list_tools() -> Value {
    json!({ "tools": TOOLS.iter().map(|t| json!({
        "name": t.name, "title": t.title, "description": t.description,
        "inputSchema": if t.name == "get_biological_age" { age_schema() } else { days_schema() }
    })).collect::<Vec<_>>() })
}

fn days_argument(args: Option<&Value>) -> i64 {
    let raw = args.and_then(|a| a.get("days"));
    let v = match raw {
        Some(Value::Number(n)) => n.as_f64(),
        Some(Value::String(s)) => s.trim().parse::<f64>().ok(),
        _ => None,
    };
    let v = v.filter(|v| v.is_finite() && *v > 0.0).unwrap_or(30.0);
    clamp(v, 7.0, 90.0) as i64
}

fn round1(v: Option<f64>) -> Value {
    num::opt_value(v.map(|v| js_round(v * 10.0) / 10.0))
}

fn newest_first(s: &[DailySummary]) -> Vec<DailySummary> {
    let mut v = s.to_vec();
    v.sort_by(|a, b| b.day.cmp(&a.day));
    v
}

fn night_ending_on(nights: &[SleepSession], on: chrono::DateTime<chrono::Utc>) -> Option<&SleepSession> {
    nights.iter().find(|n| is_same_day(n.end_date, on))
}

fn describe_night(n: &SleepSession, goal: f64) -> Value {
    let mut stages = Map::new();
    for k in SLEEP_STAGE_ORDER {
        stages.insert(k.key().into(), num::value(stage_minutes(n, k)));
    }
    json!({
        "date": zoned_day(night_day(n)),
        "start": zoned_iso(n.start_date),
        "end": zoned_iso(n.end_date),
        "minutesAsleep": num::value(n.minutes_asleep),
        "minutesAwake": num::value(n.minutes_awake),
        "efficiencyPercent": num::value(js_round(sleep_efficiency(n) * 100.0)),
        "score": num::value(js_round(sleep_score(n, goal))),
        "stageMinutes": stages,
    })
}

fn describe_summary(s: &DailySummary) -> Value {
    json!({
        "date": zoned_day(s.day),
        "steps": num::value(s.steps),
        "activeZoneMinutes": num::value(s.active_zone_minutes),
        "distanceMeters": num::value(s.distance_meters),
        "activeEnergyKcal": num::value(s.active_energy_kilocalories),
        "totalEnergyKcal": num::value(s.total_energy_kilocalories),
        "restingHeartRateBpm": num::opt_value(s.resting_heart_rate),
        "minimumHeartRateBpm": num::opt_value(s.minimum_heart_rate),
        "maximumHeartRateBpm": num::opt_value(s.maximum_heart_rate),
        "heartRateVariabilityMs": round1(s.heart_rate_variability_milliseconds),
        "respiratoryRatePerMinute": round1(s.respiratory_rate),
        "bloodOxygenPercent": round1(s.average_oxygen_saturation),
        "skinTemperatureDeviationCelsius": round1(skin_temperature_deviation(s)),
    })
}

async fn fetch(state: &AppState, session: &Session, days: i64) -> Result<HealthSnapshot, String> {
    crate::data::snapshot(&state.db, session, days).await.map_err(|e| e.to_string())
}

async fn run(state: &AppState, session: &Session, name: &str, args: Option<&Value>) -> Result<Value, String> {
    let goals = &config::get().goals;
    let days = days_argument(args);
    match name {
        "get_health_summary" => {
            let snap = fetch(state, session, days).await?;
            let summaries = newest_first(&snap.summaries);
            let today = summaries.first().ok_or("No data in the synced window.")?;
            let history = &summaries[1..];
            let last_night = night_ending_on(&snap.nights, today.day);
            let scores = compute_scores(today, history, last_night, &snap.samples, goals);
            Ok(json!({
                "syncedAt": zoned_iso(snap.synced_at),
                "timeZone": tz().name(),
                "demoData": snap.demo,
                "goals": {
                    "steps": num::value(goals.steps),
                    "zoneMinutes": num::value(goals.zone_minutes),
                    "sleepMinutes": num::value(goals.sleep_minutes)
                },
                "scores": {
                    "recovery": round1(scores.recovery),
                    "sleep": round1(scores.sleep),
                    "effort": round1(Some(scores.effort)),
                    "energyPercentLeft": round1(scores.energy),
                    "stress": scores.stress.as_ref().map(|s| json!({
                        "level": num::value(js_round(s.level)),
                        "band": stress_band(s),
                        "minutes": {
                            "low": num::value(s.low_minutes),
                            "moderate": num::value(s.average_minutes),
                            "high": num::value(s.high_minutes)
                        }
                    })),
                    "note": "Scores are Aorta's own estimates from heart rate, HRV and sleep — the Google Health API has no score of its own."
                },
                "today": describe_summary(today),
                "lastNight": last_night.map(|n| describe_night(n, goals.sleep_minutes)),
                "partialFailures": snap.partial_failures,
            }))
        }
        "get_daily_summaries" => {
            let snap = fetch(state, session, days).await?;
            Ok(Value::Array(newest_first(&snap.summaries).iter().map(describe_summary).collect()))
        }
        "get_sleep_nights" => {
            let snap = fetch(state, session, days).await?;
            let mut nights = snap.nights.clone();
            nights.sort_by(|a, b| b.end_date.cmp(&a.end_date));
            Ok(Value::Array(nights.iter().map(|n| describe_night(n, goals.sleep_minutes)).collect()))
        }
        "get_workouts" => {
            let snap = fetch(state, session, days).await?;
            let mut w = snap.workouts.clone();
            w.sort_by(|a, b| b.start_date.cmp(&a.start_date));
            Ok(Value::Array(
                w.iter()
                    .map(|w| {
                        json!({
                            "title": workout_title(w),
                            "activityType": w.activity_type,
                            "date": zoned_day(w.start_date),
                            "start": zoned_iso(w.start_date),
                            "end": zoned_iso(w.end_date),
                            "minutes": num::value(js_round(workout_minutes(w))),
                            "distanceMeters": num::opt_value(w.distance_meters),
                            "pace": workout_pace(w),
                            "averageHeartRateBpm": num::opt_value(w.average_heart_rate),
                            "maximumHeartRateBpm": num::opt_value(w.maximum_heart_rate),
                            "kilocalories": num::opt_value(w.kilocalories),
                            "steps": num::opt_value(w.steps),
                        })
                    })
                    .collect(),
            ))
        }
        "get_score_history" => {
            let snap = fetch(state, session, days).await?;
            let summaries = newest_first(&snap.summaries);
            Ok(Value::Array(
                summaries
                    .iter()
                    .enumerate()
                    .map(|(i, s)| {
                        let past = &summaries[i + 1..];
                        let sleep = night_ending_on(&snap.nights, s.day).map(|n| sleep_score(n, goals.sleep_minutes));
                        json!({
                            "date": zoned_day(s.day),
                            "recovery": round1(recovery_score(s, past, sleep)),
                            "sleep": round1(sleep),
                            "effort": round1(Some(effort_score(s, past, goals))),
                        })
                    })
                    .collect(),
            ))
        }
        "get_biological_age" => {
            use crate::health::age::{self, Inputs, Sex};
            let arg = |k: &str| args.and_then(|a| a.get(k)).and_then(|v| v.as_str()).map(str::to_string);
            let (stored_birth, stored_sex) = if session.demo {
                (Some("1994-06-15".to_string()), Some("male".to_string()))
            } else {
                (
                    crate::store::birth_date(&state.db, session.user_id).await.ok().flatten(),
                    crate::store::sex(&state.db, session.user_id).await.ok().flatten(),
                )
            };
            let raw = arg("birthDate").or(stored_birth)
                .ok_or("No birth date on file. Ask the wearer for it and pass birthDate (YYYY-MM-DD), or have them save it on the Aorta page.")?;
            let birth = chrono::NaiveDate::parse_from_str(&raw, "%Y-%m-%d").map_err(|_| "birthDate must be YYYY-MM-DD.")?;
            let sex = arg("sex").or(stored_sex).as_deref().and_then(Sex::parse);

            let snap = fetch(state, session, 180).await?;
            let today = crate::health::time::local_date(chrono::Utc::now());
            let inputs = Inputs { summaries: &snap.summaries, nights: &snap.nights, vo2: &snap.vo2_max, body: &snap.body };
            let cha = age::compute(birth, sex, &inputs, today)
                .ok_or("Not enough data: Coachable Health Age needs at least five valid weeks (two complete days of steps, resting heart rate and main sleep) in the last 90 days.")?;
            let previous = age::compute(birth, sex, &inputs, today - chrono::Duration::days(age::WINDOW_DAYS));
            let change = previous.as_ref().map(|p| cha.delta - p.delta);
            let verdict = if cha.delta <= -1.0 { "younger" } else if cha.delta >= 1.0 { "older" } else { "on par" };

            Ok(json!({
                "model": "Coachable Health Age (Google Research, arXiv:2611.08568)",
                "chronologicalAge": round1(Some(cha.chronological)),
                "healthAge": round1(Some(cha.health_age)),
                "deltaYears": round1(Some(cha.delta)),
                "verdict": verdict,
                "changeVsPrevious90Days": round1(change),
                "trend": change.map(age::trend_label),
                "window": { "days": age::WINDOW_DAYS, "end": today.to_string(), "validWeeks": cha.valid_weeks },
                "sex": sex.map(|s| s.key()),
                "domains": cha.domains.iter().map(|d| json!({
                    "key": d.key,
                    "core": d.core,
                    "measured": d.measured(),
                    "value": round1(d.value),
                    "expected": round1(d.expected),
                    "weight": d.weight,
                    "adjustedHazardRatio": num::value(js_round(d.hazard_ratio() * 100.0) / 100.0),
                    "yearsEffect": round1(Some(d.years)),
                })).collect::<Vec<_>>(),
                "units": { "rhr": "bpm, 90-day mean", "steps": "steps/day, 90-day mean", "sleepDuration": "hours of main sleep/night, 90-day mean", "azm": "Active Zone Minutes/week (moderate + 2 x vigorous)", "vo2max": "mL/kg/min vs FRIEND expected for age, sex, weight", "sleepRegularity": "SD of main-sleep midpoint, minutes", "insulinResistance": "not available from Google Health" },
                "note": "Coachable Health Age as defined by Lee, Esmaeilpour et al. (Google Research, 2026): DeltaAge = sum(w_i * log HR_i) / 0.1, Health Age = age + DeltaAge (floor 18). Core domains use the paper's piecewise hazard ratios (resting HR <=60 bpm reference, 8,000 steps reference capped at 9,000, 6-9 h sleep reference, AZM <115 min/week reference plateauing at 500) and its collinearity weights (sleep 0.879, RHR 0.707, AZM 0.695, steps 0.477). VO2 max (FRIEND equation, needs sex and weight) and sleep-midpoint regularity count with weight 1 when measured. The core four can make you at most 3.3 years younger; irregular sleep can add up to 7.5 years. Trend uses the paper's thresholds: improved <= -1 year, deteriorated >= +1 year vs the previous 90 days. Estimate, not a medical measurement.",
                "demoData": snap.demo,
            }))
        }
        other => Err(format!("Unknown tool: {other}")),
    }
}

async fn call_tool(state: &AppState, session: &Session, params: Option<&Value>) -> Value {
    let name = params.and_then(|p| p.get("name")).and_then(|n| n.as_str()).unwrap_or("");
    if !TOOLS.iter().any(|t| t.name == name) {
        return json!({ "content": [{ "type": "text", "text": format!("Unknown tool: {name}") }], "isError": true });
    }
    match run(state, session, name, params.and_then(|p| p.get("arguments"))).await {
        Ok(payload) => json!({ "content": [{ "type": "text", "text": serde_json::to_string_pretty(&payload).unwrap_or_default() }] }),
        Err(e) => json!({ "content": [{ "type": "text", "text": format!("Error: {e}") }], "isError": true }),
    }
}

/// One JSON-RPC message → its reply, or `None` for notifications/responses.
pub async fn handle(state: &AppState, session: &Session, msg: &Value) -> Option<Value> {
    let id = msg.get("id").filter(|v| !v.is_null())?.clone();
    let method = msg.get("method")?.as_str()?;
    let params = msg.get("params");
    let reply = |result: Value| json!({ "jsonrpc": "2.0", "id": id, "result": result });
    Some(match method {
        "initialize" => {
            let requested = params.and_then(|p| p.get("protocolVersion")).and_then(|v| v.as_str()).unwrap_or("");
            let version = if PROTOCOL_VERSIONS.contains(&requested) { requested } else { PROTOCOL_VERSIONS[0] };
            let client = params.and_then(|p| p.get("clientInfo"));
            tracing::info!(
                "mcp initialize: client={} {} requested={} negotiated={}",
                client.and_then(|c| c.get("name")).and_then(|v| v.as_str()).unwrap_or("?"),
                client.and_then(|c| c.get("version")).and_then(|v| v.as_str()).unwrap_or("?"),
                requested,
                version
            );
            reply(json!({ "protocolVersion": version, "capabilities": { "tools": {} }, "serverInfo": server_info() }))
        }
        "ping" => reply(json!({})),
        "tools/list" => reply(list_tools()),
        "tools/call" => reply(call_tool(state, session, params).await),
        other => json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": format!("Method not found: {other}") } }),
    })
}
