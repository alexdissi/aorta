package health

import (
	"aorta/internal/platform/database"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"
	"uuid"

	"github.com/jackc/pgx/v5"
)

type Store struct {
	db *database.DB
}

func NewStore(db *database.DB) *Store {
	return &Store{db: db}
}

func (r *Store) Write(ctx context.Context, userID, connectionID uuid.UUID, b Batch) error {
	var q pgx.Batch
	for _, d := range b.Days {
		q.Queue(`INSERT INTO health_days (connection_id, user_id, day, steps, distance_m, zone_minutes, moderate_zone_minutes,
			vigorous_zone_minutes, active_kcal, total_kcal, resting_hr, min_hr, avg_hr, max_hr, hrv_ms, respiratory_rate,
			spo2_percent, skin_temp_c, skin_temp_baseline_c)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
			ON CONFLICT (connection_id, day) DO UPDATE SET
			  steps = COALESCE(EXCLUDED.steps, health_days.steps),
			  distance_m = COALESCE(EXCLUDED.distance_m, health_days.distance_m),
			  zone_minutes = COALESCE(EXCLUDED.zone_minutes, health_days.zone_minutes),
			  moderate_zone_minutes = COALESCE(EXCLUDED.moderate_zone_minutes, health_days.moderate_zone_minutes),
			  vigorous_zone_minutes = COALESCE(EXCLUDED.vigorous_zone_minutes, health_days.vigorous_zone_minutes),
			  active_kcal = COALESCE(EXCLUDED.active_kcal, health_days.active_kcal),
			  total_kcal = COALESCE(EXCLUDED.total_kcal, health_days.total_kcal),
			  resting_hr = COALESCE(EXCLUDED.resting_hr, health_days.resting_hr),
			  min_hr = COALESCE(EXCLUDED.min_hr, health_days.min_hr),
			  avg_hr = COALESCE(EXCLUDED.avg_hr, health_days.avg_hr),
			  max_hr = COALESCE(EXCLUDED.max_hr, health_days.max_hr),
			  hrv_ms = COALESCE(EXCLUDED.hrv_ms, health_days.hrv_ms),
			  respiratory_rate = COALESCE(EXCLUDED.respiratory_rate, health_days.respiratory_rate),
			  spo2_percent = COALESCE(EXCLUDED.spo2_percent, health_days.spo2_percent),
			  skin_temp_c = COALESCE(EXCLUDED.skin_temp_c, health_days.skin_temp_c),
			  skin_temp_baseline_c = COALESCE(EXCLUDED.skin_temp_baseline_c, health_days.skin_temp_baseline_c),
			  updated_at = now()`,
			connectionID, userID, d.Date, d.Steps, d.DistanceM, d.ZoneMinutes, d.ModerateZoneMinutes, d.VigorousZoneMinutes,
			d.ActiveKcal, d.TotalKcal, d.RestingHR, d.MinHR, d.AvgHR, d.MaxHR, d.HrvMs, d.RespiratoryRate, d.Spo2Percent,
			d.SkinTempC, d.SkinTempBaselineC)
	}
	for _, s := range b.Sleep {
		stages, err := json.Marshal(s.Stages)
		if err != nil {
			return fmt.Errorf("encode sleep stages: %w", err)
		}
		q.Queue(`INSERT INTO sleep_sessions (connection_id, user_id, external_id, wake_day, start_at, end_at, minutes_asleep,
			minutes_awake, minutes_light, minutes_deep, minutes_rem, stages)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
			ON CONFLICT (connection_id, external_id) DO UPDATE SET
			  wake_day = EXCLUDED.wake_day, start_at = EXCLUDED.start_at, end_at = EXCLUDED.end_at,
			  minutes_asleep = EXCLUDED.minutes_asleep, minutes_awake = EXCLUDED.minutes_awake,
			  minutes_light = EXCLUDED.minutes_light, minutes_deep = EXCLUDED.minutes_deep,
			  minutes_rem = EXCLUDED.minutes_rem, stages = EXCLUDED.stages, updated_at = now()`,
			connectionID, userID, s.ExternalID, s.WakeDay, s.Start, s.End, s.MinutesAsleep, s.MinutesAwake,
			s.MinutesLight, s.MinutesDeep, s.MinutesRem, stages)
	}
	for _, w := range b.Workouts {
		q.Queue(`INSERT INTO workouts (connection_id, user_id, external_id, day, start_at, end_at, activity_type, display_name,
			active_seconds, distance_m, kcal, steps, avg_hr, max_hr)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
			ON CONFLICT (connection_id, external_id) DO UPDATE SET
			  day = EXCLUDED.day, start_at = EXCLUDED.start_at, end_at = EXCLUDED.end_at,
			  activity_type = EXCLUDED.activity_type, display_name = EXCLUDED.display_name,
			  active_seconds = EXCLUDED.active_seconds, distance_m = EXCLUDED.distance_m, kcal = EXCLUDED.kcal,
			  steps = EXCLUDED.steps, avg_hr = EXCLUDED.avg_hr, max_hr = EXCLUDED.max_hr, updated_at = now()`,
			connectionID, userID, w.ExternalID, w.Day, w.Start, w.End, w.ActivityType, w.DisplayName, w.ActiveSeconds,
			w.DistanceM, w.Kcal, w.Steps, w.AvgHR, w.MaxHR)
	}
	for _, h := range b.HeartRate {
		q.Queue(`INSERT INTO heart_rate_days (connection_id, user_id, day, bpm) VALUES ($1, $2, $3, $4)
			ON CONFLICT (connection_id, day) DO UPDATE SET bpm = EXCLUDED.bpm, updated_at = now()`,
			connectionID, userID, h.Day, h.BPM)
	}
	if q.Len() == 0 {
		return nil
	}
	err := r.db.Q(ctx).SendBatch(ctx, &q).Close()
	if err != nil {
		return fmt.Errorf("write health batch: %w", err)
	}
	return nil
}

func (r *Store) DeleteHeartRateBefore(ctx context.Context, day time.Time) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx, `DELETE FROM heart_rate_days WHERE day < $1`, day)
	if err != nil {
		return fmt.Errorf("delete old heart rate: %w", err)
	}
	return nil
}

func (r *Store) Days(ctx context.Context, userID uuid.UUID, from, to time.Time) ([]Day, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	rows, err := r.db.Q(ctx).Query(ctx,
		`SELECT DISTINCT ON (day) day, steps, distance_m, zone_minutes, moderate_zone_minutes, vigorous_zone_minutes,
		   active_kcal, total_kcal, resting_hr, min_hr, avg_hr, max_hr, hrv_ms, respiratory_rate, spo2_percent,
		   skin_temp_c, skin_temp_baseline_c
		 FROM health_days WHERE user_id = $1 AND day BETWEEN $2 AND $3
		 ORDER BY day, updated_at DESC`, userID, from, to)
	if err != nil {
		return nil, fmt.Errorf("list health days: %w", err)
	}
	out, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Day, error) {
		var d Day
		err := row.Scan(&d.Date, &d.Steps, &d.DistanceM, &d.ZoneMinutes, &d.ModerateZoneMinutes, &d.VigorousZoneMinutes,
			&d.ActiveKcal, &d.TotalKcal, &d.RestingHR, &d.MinHR, &d.AvgHR, &d.MaxHR, &d.HrvMs, &d.RespiratoryRate,
			&d.Spo2Percent, &d.SkinTempC, &d.SkinTempBaselineC)
		return d, err
	})
	if err != nil {
		return nil, fmt.Errorf("scan health days: %w", err)
	}
	return out, nil
}

func (r *Store) Sleep(ctx context.Context, userID uuid.UUID, from, to time.Time) ([]SleepSession, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	rows, err := r.db.Q(ctx).Query(ctx,
		`SELECT external_id, wake_day, start_at, end_at, minutes_asleep, minutes_awake, minutes_light, minutes_deep,
		   minutes_rem, stages
		 FROM sleep_sessions WHERE user_id = $1 AND wake_day BETWEEN $2 AND $3
		 ORDER BY wake_day, start_at`, userID, from, to)
	if err != nil {
		return nil, fmt.Errorf("list sleep sessions: %w", err)
	}
	out, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (SleepSession, error) {
		var s SleepSession
		var stages []byte
		err := row.Scan(&s.ExternalID, &s.WakeDay, &s.Start, &s.End, &s.MinutesAsleep, &s.MinutesAwake, &s.MinutesLight,
			&s.MinutesDeep, &s.MinutesRem, &stages)
		if err != nil {
			return s, err
		}
		return s, json.Unmarshal(stages, &s.Stages)
	})
	if err != nil {
		return nil, fmt.Errorf("scan sleep sessions: %w", err)
	}
	return out, nil
}

func (r *Store) Workouts(ctx context.Context, userID uuid.UUID, from, to time.Time) ([]Workout, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	rows, err := r.db.Q(ctx).Query(ctx,
		`SELECT external_id, day, start_at, end_at, activity_type, display_name, active_seconds, distance_m, kcal, steps,
		   avg_hr, max_hr
		 FROM workouts WHERE user_id = $1 AND day BETWEEN $2 AND $3 ORDER BY start_at DESC`, userID, from, to)
	if err != nil {
		return nil, fmt.Errorf("list workouts: %w", err)
	}
	out, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Workout, error) {
		var w Workout
		err := row.Scan(&w.ExternalID, &w.Day, &w.Start, &w.End, &w.ActivityType, &w.DisplayName, &w.ActiveSeconds,
			&w.DistanceM, &w.Kcal, &w.Steps, &w.AvgHR, &w.MaxHR)
		return w, err
	})
	if err != nil {
		return nil, fmt.Errorf("scan workouts: %w", err)
	}
	return out, nil
}

func (r *Store) HeartRate(ctx context.Context, userID uuid.UUID, day time.Time) (HeartRateDay, bool, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	h := HeartRateDay{Day: day}
	err := r.db.Q(ctx).QueryRow(ctx,
		`SELECT bpm FROM heart_rate_days WHERE user_id = $1 AND day = $2 ORDER BY updated_at DESC LIMIT 1`, userID, day,
	).Scan(&h.BPM)
	if errors.Is(err, pgx.ErrNoRows) {
		return h, false, nil
	}
	if err != nil {
		return h, false, fmt.Errorf("read heart rate: %w", err)
	}
	return h, true, nil
}
