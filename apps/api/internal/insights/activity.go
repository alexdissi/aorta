package insights

import (
	"aorta/internal/health"
	"aorta/internal/scores"
	"time"
)

const (
	acuteDays   = 7
	chronicDays = 28
	maxWorkouts = 20
)

type ActivityDay struct {
	Date        string   `json:"date"`
	Steps       *int     `json:"steps"`
	ZoneMinutes *int     `json:"zone_minutes"`
	ActiveKcal  *float64 `json:"active_kcal"`
	DistanceM   *float64 `json:"distance_m"`
	Effort      *int     `json:"effort"`
}

type WorkoutOutput struct {
	ID        string    `json:"id"`
	Date      string    `json:"date"`
	Start     time.Time `json:"start"`
	Title     *string   `json:"title"`
	Type      *string   `json:"type"`
	Minutes   int       `json:"minutes"`
	DistanceM *float64  `json:"distance_m"`
	Kcal      *float64  `json:"kcal"`
	AvgHR     *float64  `json:"avg_hr"`
	MaxHR     *float64  `json:"max_hr"`
}

type ActivityOutput struct {
	Goals           ActivityGoals   `json:"goals"`
	Days            []ActivityDay   `json:"days"`
	Steps7          *float64        `json:"steps_7"`
	ZoneWeek        int             `json:"zone_week"`
	ZoneWeekGoal    int             `json:"zone_week_goal"`
	WeekDaysElapsed int             `json:"week_days_elapsed"`
	LoadRatio       *float64        `json:"load_ratio"`
	Acute           *float64        `json:"acute"`
	Chronic         *float64        `json:"chronic"`
	Workouts        []WorkoutOutput `json:"workouts"`
	WorkoutCount    int             `json:"workout_count"`
	WorkoutMinutes  int             `json:"workout_minutes"`
	ByType          []TypeOutput    `json:"by_type"`
	Highlights      []Highlight     `json:"highlights"`
}

type ActivityGoals struct {
	Steps       int `json:"steps"`
	ZoneMinutes int `json:"zone_minutes"`
}

type activityInput struct {
	Days     []health.Day
	Scores   []scores.DayScores
	Workouts []health.Workout
	Goals    ActivityGoals
	Today    time.Time
	Range    int
}

func workoutMinutes(w health.Workout) int {
	if w.ActiveSeconds != nil && *w.ActiveSeconds > 0 {
		return *w.ActiveSeconds / 60
	}
	return int(w.End.Sub(w.Start).Minutes())
}

func computeActivity(in activityInput) ActivityOutput {
	byDate := map[time.Time]health.Day{}
	for _, d := range in.Days {
		byDate[d.Date] = d
	}
	effort := map[time.Time]float64{}
	for _, s := range in.Scores {
		if s.Effort != nil {
			effort[s.Date] = *s.Effort
		}
	}
	out := ActivityOutput{Goals: in.Goals, ZoneWeekGoal: in.Goals.ZoneMinutes * 7, Workouts: []WorkoutOutput{}}
	for _, d := range window(in.Today, in.Range) {
		day := byDate[d]
		row := ActivityDay{Date: dateKey(d), Steps: day.Steps, ZoneMinutes: day.ZoneMinutes, ActiveKcal: roundPtr(day.ActiveKcal), DistanceM: roundPtr(day.DistanceM)}
		if e, ok := effort[d]; ok {
			row.Effort = rounded(&e)
		}
		out.Days = append(out.Days, row)
	}

	var steps []float64
	for _, d := range window(in.Today, 7) {
		if s := byDate[d].Steps; s != nil && *s > 0 {
			steps = append(steps, float64(*s))
		}
	}
	out.Steps7 = meanOf(steps)

	weekday := (int(in.Today.Weekday()) + 6) % 7
	out.WeekDaysElapsed = weekday + 1
	for _, d := range window(in.Today, weekday+1) {
		if z := byDate[d].ZoneMinutes; z != nil {
			out.ZoneWeek += *z
		}
	}

	sum := func(days int) (float64, int) {
		var total float64
		seen := 0
		for _, d := range window(in.Today, days) {
			total += effort[d]
			if _, ok := byDate[d]; ok {
				seen++
			}
		}
		return total / float64(days), seen
	}
	acute, _ := sum(acuteDays)
	chronic, seen := sum(chronicDays)
	out.Acute, out.Chronic = round1(acute), round1(chronic)
	if seen >= 21 && chronic > 5 {
		out.LoadRatio = round1(acute / chronic)
	}

	from := in.Today.AddDate(0, 0, -(in.Range - 1))
	out.ByType = byType(in.Workouts, from, in.Today)
	recovery := map[time.Time]float64{}
	for _, s := range in.Scores {
		if s.Recovery != nil {
			recovery[s.Date] = *s.Recovery
		}
	}
	for _, w := range in.Workouts {
		if w.Day.Before(from) || w.Day.After(in.Today) {
			continue
		}
		out.WorkoutCount++
		out.WorkoutMinutes += workoutMinutes(w)
		if len(out.Workouts) < maxWorkouts {
			title := w.DisplayName
			if title == nil {
				title = w.ActivityType
			}
			out.Workouts = append(out.Workouts, WorkoutOutput{
				ID: w.ID.String(), Date: dateKey(w.Day), Start: w.Start, Title: title, Type: w.ActivityType, Minutes: workoutMinutes(w),
				DistanceM: roundPtr(w.DistanceM), Kcal: roundPtr(w.Kcal), AvgHR: roundPtr(w.AvgHR), MaxHR: roundPtr(w.MaxHR),
			})
		}
	}
	out.Highlights = activityHighlights(out, recovery)
	return out
}
