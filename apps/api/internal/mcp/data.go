package mcp

import (
	"aorta/internal/health"
	"aorta/internal/insights"
	"aorta/internal/scores"
	"aorta/internal/users"
	"context"
	"fmt"
	"math"
	"time"
	"uuid"
)

type Data struct {
	Health   *health.Service
	Scores   *scores.Service
	Insights *insights.Service
	Users    *users.Service
	Now      func() time.Time
}

func round(v *float64, digits int) *float64 {
	if v == nil {
		return nil
	}
	p := math.Pow(10, float64(digits))
	r := math.Round(*v*p) / p
	return &r
}

func (d *Data) today(ctx context.Context, userID uuid.UUID) (time.Time, *time.Location, error) {
	loc, err := d.Users.Location(ctx, userID)
	if err != nil {
		return time.Time{}, nil, err
	}
	return health.DateOf(d.Now(), loc), loc, nil
}

type dayRow struct {
	Date              string   `json:"date"`
	Steps             *int     `json:"steps"`
	DistanceKm        *float64 `json:"distance_km"`
	ZoneMinutes       *int     `json:"active_zone_minutes"`
	ActiveKcal        *float64 `json:"active_kcal"`
	RestingHR         *float64 `json:"resting_heart_rate_bpm"`
	HRV               *float64 `json:"hrv_ms"`
	RespiratoryRate   *float64 `json:"respiratory_rate_per_min"`
	Spo2              *float64 `json:"spo2_percent"`
	SkinTempDeviation *float64 `json:"skin_temperature_deviation_c"`
}

func toDayRow(day health.Day) dayRow {
	var km *float64
	if day.DistanceM != nil {
		v := *day.DistanceM / 1000
		km = round(&v, 2)
	}
	return dayRow{
		Date: day.Date.Format(time.DateOnly), Steps: day.Steps, DistanceKm: km, ZoneMinutes: day.ZoneMinutes,
		ActiveKcal: round(day.ActiveKcal, 0), RestingHR: round(day.RestingHR, 1), HRV: round(day.HrvMs, 1),
		RespiratoryRate: round(day.RespiratoryRate, 1), Spo2: round(day.Spo2Percent, 1), SkinTempDeviation: round(day.SkinTempC, 2),
	}
}

type workoutRow struct {
	ID            string   `json:"workout_id"`
	Title         *string  `json:"title"`
	Type          *string  `json:"activity_type"`
	Date          string   `json:"date"`
	Start         string   `json:"start"`
	Minutes       int      `json:"active_minutes"`
	DistanceKm    *float64 `json:"distance_km"`
	PacePerKm     *string  `json:"pace_per_km"`
	AvgHR         *float64 `json:"avg_heart_rate_bpm"`
	MaxHR         *float64 `json:"max_heart_rate_bpm"`
	Kcal          *float64 `json:"kcal"`
	Steps         *int     `json:"steps"`
	ElevationGain *float64 `json:"elevation_gain_m"`
	HasGPS        bool     `json:"has_gps"`
}

func paceLabel(secondsPerKm float64) string {
	total := int(math.Round(secondsPerKm))
	return fmt.Sprintf("%d:%02d", total/60, total%60)
}

func workoutSeconds(w health.Workout) float64 {
	if w.ActiveSeconds != nil {
		return float64(*w.ActiveSeconds)
	}
	return w.End.Sub(w.Start).Seconds()
}

func toWorkoutRow(w health.Workout, loc *time.Location) workoutRow {
	seconds := workoutSeconds(w)
	row := workoutRow{
		ID: w.ID.String(), Title: w.DisplayName, Type: w.ActivityType, Date: w.Day.Format(time.DateOnly),
		Start: w.Start.In(loc).Format("2006-01-02 15:04"), Minutes: int(math.Round(seconds / 60)),
		AvgHR: round(w.AvgHR, 0), MaxHR: round(w.MaxHR, 0), Kcal: round(w.Kcal, 0), Steps: w.Steps,
		ElevationGain: round(w.ElevationM, 0), HasGPS: w.HasGPS,
	}
	if w.DistanceM != nil && *w.DistanceM >= 100 {
		km := *w.DistanceM / 1000
		row.DistanceKm = round(&km, 2)
		pace := paceLabel(seconds / km)
		row.PacePerKm = &pace
	}
	return row
}

func (d *Data) Profile(ctx context.Context, userID uuid.UUID) (any, error) {
	me, err := d.Users.Me(ctx, userID)
	if err != nil {
		return nil, err
	}
	return map[string]any{
		"display_name": me.DisplayName, "birth_date": me.BirthDate, "sex": me.Sex,
		"timezone": me.Timezone, "goals": me.Goals,
	}, nil
}

func (d *Data) Today(ctx context.Context, userID uuid.UUID) (any, error) {
	today, loc, err := d.today(ctx, userID)
	if err != nil {
		return nil, err
	}
	r := health.Range{From: today.AddDate(0, 0, -1), To: today}
	days, err := d.Health.Days(ctx, userID, r)
	if err != nil {
		return nil, err
	}
	nights, err := d.Health.Sleep(ctx, userID, health.Range{From: today, To: today})
	if err != nil {
		return nil, err
	}
	dayScores, err := d.Scores.Range(ctx, userID, health.Range{From: today, To: today})
	if err != nil {
		return nil, err
	}
	workouts, err := d.Health.Workouts(ctx, userID, health.Range{From: today.AddDate(0, 0, -6), To: today})
	if err != nil {
		return nil, err
	}
	profile, err := d.Profile(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := map[string]any{"date": today.Format(time.DateOnly), "profile": profile}
	for _, day := range days {
		if day.Date.Equal(today) {
			out["today"] = toDayRow(day)
		}
	}
	if len(dayScores) > 0 {
		s := dayScores[len(dayScores)-1]
		out["scores"] = map[string]any{
			"recovery": round(s.Recovery, 0), "sleep": round(s.Sleep, 0), "effort": round(s.Effort, 0),
			"hrv_ms":                 map[string]any{"value": round(s.HRV.Value, 1), "baseline_30d": round(s.HRV.Baseline, 1)},
			"resting_heart_rate_bpm": map[string]any{"value": round(s.RestingHR.Value, 1), "baseline_30d": round(s.RestingHR.Baseline, 1)},
			"scale":                  "0-100. Recovery 67+ well recovered, 34-66 moderate, under 34 take it easy.",
		}
	}
	var main *health.SleepSession
	for i := range nights {
		if main == nil || nights[i].MinutesAsleep > main.MinutesAsleep {
			main = &nights[i]
		}
	}
	if main != nil {
		out["last_night"] = map[string]any{
			"bed": main.Start.In(loc).Format("15:04"), "wake": main.End.In(loc).Format("15:04"),
			"minutes_asleep": main.MinutesAsleep, "minutes_awake": main.MinutesAwake,
			"minutes_deep": main.MinutesDeep, "minutes_rem": main.MinutesRem, "minutes_light": main.MinutesLight,
		}
	}
	recent := make([]workoutRow, 0, len(workouts))
	for _, w := range workouts[:min(len(workouts), 5)] {
		recent = append(recent, toWorkoutRow(w, loc))
	}
	out["recent_workouts"] = recent
	return out, nil
}

func (d *Data) Sleep(ctx context.Context, userID uuid.UUID, days int) (any, error) {
	return d.Insights.Sleep(ctx, userID, days)
}

func (d *Data) Recovery(ctx context.Context, userID uuid.UUID, days int) (any, error) {
	return d.Insights.Recovery(ctx, userID, days)
}

func (d *Data) Activity(ctx context.Context, userID uuid.UUID, days int) (any, error) {
	return d.Insights.Activity(ctx, userID, days)
}

func (d *Data) DailyMetrics(ctx context.Context, userID uuid.UUID, days int) (any, error) {
	today, _, err := d.today(ctx, userID)
	if err != nil {
		return nil, err
	}
	list, err := d.Health.Days(ctx, userID, health.Range{From: today.AddDate(0, 0, -(days - 1)), To: today})
	if err != nil {
		return nil, err
	}
	rows := make([]dayRow, 0, len(list))
	for i := len(list) - 1; i >= 0; i-- {
		rows = append(rows, toDayRow(list[i]))
	}
	return map[string]any{"days": rows, "order": "newest first"}, nil
}

func (d *Data) Workouts(ctx context.Context, userID uuid.UUID, days int, sport string) (any, error) {
	today, loc, err := d.today(ctx, userID)
	if err != nil {
		return nil, err
	}
	list, err := d.Health.Workouts(ctx, userID, health.Range{From: today.AddDate(0, 0, -(days - 1)), To: today})
	if err != nil {
		return nil, err
	}
	rows := make([]workoutRow, 0, len(list))
	for _, w := range list {
		if sport != "" && (w.ActivityType == nil || *w.ActivityType != sport) {
			continue
		}
		rows = append(rows, toWorkoutRow(w, loc))
	}
	return map[string]any{"workouts": rows, "count": len(rows), "order": "newest first"}, nil
}

func (d *Data) Workout(ctx context.Context, userID, id uuid.UUID) (any, error) {
	_, loc, err := d.today(ctx, userID)
	if err != nil {
		return nil, err
	}
	w, route, err := d.Health.Workout(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	splits := make([]map[string]any, 0, len(w.Splits))
	covered := 0.0
	for _, sp := range w.Splits {
		covered += sp.DistanceM
		item := map[string]any{"until_km": math.Round(covered/10) / 100, "seconds": math.Round(sp.ActiveSeconds)}
		if sp.DistanceM > 0 {
			item["pace_per_km"] = paceLabel(sp.ActiveSeconds / sp.DistanceM * 1000)
		}
		splits = append(splits, item)
	}
	out := map[string]any{"workout": toWorkoutRow(w, loc), "splits": splits}
	if w.Zones != nil {
		out["heart_rate_zone_seconds"] = w.Zones
	}
	if route != nil {
		out["gps"] = map[string]any{
			"recorded": true, "samples": len(route.Samples.Seconds),
			"note": "The map and coordinates stay in Aorta. Open the workout in the app to see the route.",
		}
	}
	return out, nil
}
