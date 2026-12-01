package strava

import (
	"aorta/internal/health"
	"context"
	"fmt"
	"strings"
	"time"
	"unicode"
)

const (
	pageSize = 200
	maxPages = 10
)

type activity struct {
	ID                 int64     `json:"id"`
	Name               string    `json:"name"`
	SportType          string    `json:"sport_type"`
	Type               string    `json:"type"`
	StartDate          time.Time `json:"start_date"`
	ElapsedTime        int       `json:"elapsed_time"`
	MovingTime         int       `json:"moving_time"`
	Distance           float64   `json:"distance"`
	TotalElevationGain *float64  `json:"total_elevation_gain"`
	AverageHeartrate   *float64  `json:"average_heartrate"`
	MaxHeartrate       *float64  `json:"max_heartrate"`
	Kilojoules         *float64  `json:"kilojoules"`
	Calories           *float64  `json:"calories"`
	Manual             bool      `json:"manual"`
	StartLatLng        []float64 `json:"start_latlng"`
	Map                struct {
		SummaryPolyline string `json:"summary_polyline"`
	} `json:"map"`
}

var sportTypes = map[string]string{
	"Run": "RUNNING", "TrailRun": "RUNNING", "VirtualRun": "RUNNING",
	"Walk": "WALKING", "Hike": "HIKING",
	"Ride": "BIKING", "MountainBikeRide": "BIKING", "GravelRide": "BIKING", "EBikeRide": "BIKING",
	"EMountainBikeRide": "BIKING", "VirtualRide": "BIKING", "Velomobile": "BIKING",
	"Swim":   "SWIMMING",
	"Tennis": "TENNIS", "TableTennis": "TABLE_TENNIS", "Badminton": "RACKET_SPORTS", "Padel": "RACKET_SPORTS",
	"Squash": "RACKET_SPORTS", "Pickleball": "RACKET_SPORTS", "Racquetball": "RACKET_SPORTS",
	"WeightTraining": "STRENGTH_TRAINING", "Crossfit": "STRENGTH_TRAINING", "RockClimbing": "INDOOR_CLIMBING",
	"Yoga": "YOGA", "Workout": "WORKOUT", "Rowing": "ROWING", "VirtualRow": "ROWING",
}

func activityType(a activity) string {
	sport := a.SportType
	if sport == "" {
		sport = a.Type
	}
	if mapped, ok := sportTypes[sport]; ok {
		return mapped
	}
	var b strings.Builder
	for i, r := range sport {
		if unicode.IsUpper(r) && i > 0 {
			b.WriteByte('_')
		}
		b.WriteRune(unicode.ToUpper(r))
	}
	return b.String()
}

func toWorkout(a activity, loc *time.Location) health.Workout {
	kind := activityType(a)
	name := strings.TrimSpace(a.Name)
	moving := a.MovingTime
	w := health.Workout{
		ExternalID: fmt.Sprintf("strava:%d", a.ID), Day: health.DateOf(a.StartDate, loc),
		Start: a.StartDate, End: a.StartDate.Add(time.Duration(a.ElapsedTime) * time.Second),
		ActivityType: &kind, DisplayName: &name, ActiveSeconds: &moving,
		AvgHR: a.AverageHeartrate, MaxHR: a.MaxHeartrate, ElevationM: a.TotalElevationGain,
		HasGPS: !a.Manual && (len(a.StartLatLng) == 2 || a.Map.SummaryPolyline != ""),
	}
	if a.Distance > 0 {
		d := a.Distance
		w.DistanceM = &d
	}
	switch {
	case a.Calories != nil && *a.Calories > 0:
		w.Kcal = a.Calories
	case a.Kilojoules != nil && *a.Kilojoules > 0:
		kcal := *a.Kilojoules
		w.Kcal = &kcal
	}
	return w
}

func (p *Provider) Pull(ctx context.Context, token string, window health.Window) (health.Pull, error) {
	after := time.Date(window.First().Year(), window.First().Month(), window.First().Day(), 0, 0, 0, 0, window.Location).Unix()
	var workouts []health.Workout
	for page := 1; page <= maxPages; page++ {
		var batch []activity
		err := p.api.get(ctx, token, fmt.Sprintf("/athlete/activities?after=%d&per_page=%d&page=%d", after, pageSize, page), &batch)
		if err != nil {
			return health.Pull{}, err
		}
		for _, a := range batch {
			workouts = append(workouts, toWorkout(a, window.Location))
		}
		if len(batch) < pageSize {
			break
		}
	}
	return health.Pull{Batch: health.Batch{Workouts: workouts}}, nil
}
