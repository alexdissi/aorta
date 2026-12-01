package health

import "time"

type DayOutput struct {
	Date                string   `json:"date"`
	Steps               *int     `json:"steps"`
	DistanceM           *float64 `json:"distance_m"`
	ZoneMinutes         *int     `json:"zone_minutes"`
	ModerateZoneMinutes *int     `json:"moderate_zone_minutes"`
	VigorousZoneMinutes *int     `json:"vigorous_zone_minutes"`
	ActiveKcal          *float64 `json:"active_kcal"`
	TotalKcal           *float64 `json:"total_kcal"`
	RestingHR           *float64 `json:"resting_hr"`
	MinHR               *float64 `json:"min_hr"`
	AvgHR               *float64 `json:"avg_hr"`
	MaxHR               *float64 `json:"max_hr"`
	HrvMs               *float64 `json:"hrv_ms"`
	RespiratoryRate     *float64 `json:"respiratory_rate"`
	Spo2Percent         *float64 `json:"spo2_percent"`
	SkinTempC           *float64 `json:"skin_temp_c"`
	SkinTempBaselineC   *float64 `json:"skin_temp_baseline_c"`
}

func toDay(d Day) DayOutput {
	return DayOutput{
		Date: d.Date.Format(time.DateOnly), Steps: d.Steps, DistanceM: d.DistanceM, ZoneMinutes: d.ZoneMinutes,
		ModerateZoneMinutes: d.ModerateZoneMinutes, VigorousZoneMinutes: d.VigorousZoneMinutes,
		ActiveKcal: d.ActiveKcal, TotalKcal: d.TotalKcal, RestingHR: d.RestingHR, MinHR: d.MinHR, AvgHR: d.AvgHR,
		MaxHR: d.MaxHR, HrvMs: d.HrvMs, RespiratoryRate: d.RespiratoryRate, Spo2Percent: d.Spo2Percent,
		SkinTempC: d.SkinTempC, SkinTempBaselineC: d.SkinTempBaselineC,
	}
}

type SleepOutput struct {
	ID            string       `json:"id"`
	WakeDay       string       `json:"wake_day"`
	Start         time.Time    `json:"start"`
	End           time.Time    `json:"end"`
	MinutesAsleep int          `json:"minutes_asleep"`
	MinutesAwake  int          `json:"minutes_awake"`
	MinutesLight  int          `json:"minutes_light"`
	MinutesDeep   int          `json:"minutes_deep"`
	MinutesRem    int          `json:"minutes_rem"`
	Stages        []SleepStage `json:"stages"`
}

func toSleep(s SleepSession) SleepOutput {
	stages := s.Stages
	if stages == nil {
		stages = []SleepStage{}
	}
	return SleepOutput{
		ID: s.ExternalID, WakeDay: s.WakeDay.Format(time.DateOnly), Start: s.Start, End: s.End,
		MinutesAsleep: s.MinutesAsleep, MinutesAwake: s.MinutesAwake, MinutesLight: s.MinutesLight,
		MinutesDeep: s.MinutesDeep, MinutesRem: s.MinutesRem, Stages: stages,
	}
}

type WorkoutOutput struct {
	ID            string    `json:"id"`
	Date          string    `json:"date"`
	Start         time.Time `json:"start"`
	End           time.Time `json:"end"`
	ActivityType  *string   `json:"activity_type"`
	DisplayName   *string   `json:"display_name"`
	ActiveSeconds *int      `json:"active_seconds"`
	DistanceM     *float64  `json:"distance_m"`
	Kcal          *float64  `json:"kcal"`
	Steps         *int      `json:"steps"`
	AvgHR         *float64  `json:"avg_hr"`
	MaxHR         *float64  `json:"max_hr"`
}

func toWorkout(w Workout) WorkoutOutput {
	return WorkoutOutput{
		ID: w.ID.String(), Date: w.Day.Format(time.DateOnly), Start: w.Start, End: w.End, ActivityType: w.ActivityType,
		DisplayName: w.DisplayName, ActiveSeconds: w.ActiveSeconds, DistanceM: w.DistanceM, Kcal: w.Kcal,
		Steps: w.Steps, AvgHR: w.AvgHR, MaxHR: w.MaxHR,
	}
}

type SplitOutput struct {
	DistanceM     float64 `json:"distance_m"`
	ActiveSeconds float64 `json:"active_seconds"`
}

type RouteOutput struct {
	Polyline string  `json:"polyline"`
	Samples  Samples `json:"samples"`
}

type WorkoutDetailOutput struct {
	WorkoutOutput
	HasGPS      bool          `json:"has_gps"`
	ElevationM  *float64      `json:"elevation_gain_m"`
	Splits      []SplitOutput `json:"splits"`
	Zones       *Zones        `json:"zones"`
	RouteStatus *RouteStatus  `json:"route_status"`
	Route       *RouteOutput  `json:"route"`
	BestEfforts []BestEffort  `json:"best_efforts"`
	Gear        *Gear         `json:"gear"`
	AvgCadence  *float64      `json:"avg_cadence"`
	Relative    *int          `json:"relative_effort"`
	Exertion    *int          `json:"perceived_exertion"`
	Description *string       `json:"description"`
	Sources     int           `json:"sources"`
}

func toWorkoutDetail(w Workout, route *Route) WorkoutDetailOutput {
	out := WorkoutDetailOutput{
		WorkoutOutput: toWorkout(w), HasGPS: w.HasGPS, ElevationM: w.ElevationM, Zones: w.Zones,
		RouteStatus: w.RouteStatus, Splits: make([]SplitOutput, 0, len(w.Splits)),
		BestEfforts: w.Extras.BestEfforts, Gear: w.Extras.Gear, AvgCadence: w.Extras.AvgCadence,
		Relative: w.Extras.RelativeEffort, Exertion: w.Extras.PerceivedExertion, Description: w.Extras.Description,
		Sources: max(len(w.Members), 1),
	}
	if out.BestEfforts == nil {
		out.BestEfforts = []BestEffort{}
	}
	for _, sp := range w.Splits {
		out.Splits = append(out.Splits, SplitOutput(sp))
	}
	if route != nil {
		out.Route = &RouteOutput{Polyline: route.Polyline, Samples: route.Samples}
	}
	return out
}

type HeartRateOutput struct {
	Date string  `json:"date"`
	BPM  []int16 `json:"bpm"`
}
