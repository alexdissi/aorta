use chrono::NaiveTime;
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::config::{self, Goals};

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub locale: String,
    pub clock: String,
    pub distance_unit: String,
    pub goal_sleep_min: i32,
    pub goal_bedtime: Option<String>,
    pub goal_steps: i32,
    pub goal_zone_minutes: i32,
}

impl Settings {
    pub fn goals(&self) -> Goals {
        Goals { steps: self.goal_steps as f64, zone_minutes: self.goal_zone_minutes as f64, sleep_minutes: self.goal_sleep_min as f64 }
    }
}

fn defaults() -> Settings {
    let g = &config::get().goals;
    Settings {
        locale: "fr".into(),
        clock: "24h".into(),
        distance_unit: "km".into(),
        goal_sleep_min: g.sleep_minutes as i32,
        goal_bedtime: None,
        goal_steps: g.steps as i32,
        goal_zone_minutes: g.zone_minutes as i32,
    }
}

pub async fn load(db: &PgPool, user: Uuid) -> anyhow::Result<Settings> {
    let row = sqlx::query("SELECT * FROM user_settings WHERE user_id = $1").bind(user).fetch_optional(db).await?;
    Ok(match row {
        Some(r) => Settings {
            locale: r.get("locale"),
            clock: r.get("clock"),
            distance_unit: r.get("distance_unit"),
            goal_sleep_min: r.get("goal_sleep_min"),
            goal_bedtime: r.get::<Option<NaiveTime>, _>("goal_bedtime").map(|t| t.format("%H:%M").to_string()),
            goal_steps: r.get("goal_steps"),
            goal_zone_minutes: r.get("goal_zone_minutes"),
        },
        None => defaults(),
    })
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Patch {
    pub locale: Option<String>,
    pub clock: Option<String>,
    pub distance_unit: Option<String>,
    pub goal_sleep_min: Option<i32>,
    #[serde(default, with = "double_option")]
    pub goal_bedtime: Option<Option<String>>,
    pub goal_steps: Option<i32>,
    pub goal_zone_minutes: Option<i32>,
}

mod double_option {
    use serde::{Deserialize, Deserializer};
    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Option<String>>, D::Error> {
        Ok(Some(Option::<String>::deserialize(d)?))
    }
}

pub fn validate(p: &Patch) -> Result<(), &'static str> {
    if p.locale.as_deref().is_some_and(|v| !matches!(v, "fr" | "en")) {
        return Err("locale must be fr or en.");
    }
    if p.clock.as_deref().is_some_and(|v| !matches!(v, "24h" | "12h")) {
        return Err("clock must be 24h or 12h.");
    }
    if p.distance_unit.as_deref().is_some_and(|v| !matches!(v, "km" | "mi")) {
        return Err("distanceUnit must be km or mi.");
    }
    if p.goal_sleep_min.is_some_and(|v| !(240..=720).contains(&v)) {
        return Err("goalSleepMin must be between 240 and 720.");
    }
    if p.goal_steps.is_some_and(|v| !(1000..=50000).contains(&v)) {
        return Err("goalSteps must be between 1000 and 50000.");
    }
    if p.goal_zone_minutes.is_some_and(|v| !(5..=180).contains(&v)) {
        return Err("goalZoneMinutes must be between 5 and 180.");
    }
    if let Some(Some(t)) = &p.goal_bedtime {
        if NaiveTime::parse_from_str(t, "%H:%M").is_err() {
            return Err("goalBedtime must be HH:MM or null.");
        }
    }
    Ok(())
}

pub async fn save(db: &PgPool, user: Uuid, p: Patch) -> anyhow::Result<Settings> {
    let cur = load(db, user).await?;
    let bedtime = match p.goal_bedtime {
        Some(v) => v,
        None => cur.goal_bedtime.clone(),
    }
    .and_then(|t| NaiveTime::parse_from_str(&t, "%H:%M").ok());
    sqlx::query(
        "INSERT INTO user_settings (user_id, locale, clock, distance_unit, goal_sleep_min, goal_bedtime, goal_steps, goal_zone_minutes, updated_at) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now()) ON CONFLICT (user_id) DO UPDATE SET locale = excluded.locale, clock = excluded.clock, \
         distance_unit = excluded.distance_unit, goal_sleep_min = excluded.goal_sleep_min, goal_bedtime = excluded.goal_bedtime, \
         goal_steps = excluded.goal_steps, goal_zone_minutes = excluded.goal_zone_minutes, updated_at = now()",
    )
    .bind(user)
    .bind(p.locale.unwrap_or(cur.locale))
    .bind(p.clock.unwrap_or(cur.clock))
    .bind(p.distance_unit.unwrap_or(cur.distance_unit))
    .bind(p.goal_sleep_min.unwrap_or(cur.goal_sleep_min))
    .bind(bedtime)
    .bind(p.goal_steps.unwrap_or(cur.goal_steps))
    .bind(p.goal_zone_minutes.unwrap_or(cur.goal_zone_minutes))
    .execute(db)
    .await?;
    load(db, user).await
}

pub async fn delete_user(db: &PgPool, user: Uuid) -> anyhow::Result<()> {
    sqlx::query("DELETE FROM users WHERE id = $1").bind(user).execute(db).await?;
    Ok(())
}
