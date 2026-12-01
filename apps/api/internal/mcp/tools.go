package mcp

import (
	"aorta/internal/health"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"uuid"
)

type tool struct {
	Name        string         `json:"name"`
	Title       string         `json:"title"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
	Annotations map[string]any `json:"annotations"`
}

var (
	insightDays = []int{7, 14, 30, 90}
	listDays    = []int{7, 14, 30, 90, 180, 365}
)

func schema(props map[string]any, required ...string) map[string]any {
	out := map[string]any{"type": "object", "properties": props, "additionalProperties": false}
	if len(required) > 0 {
		out["required"] = required
	}
	return out
}

func daysProp(allowed []int, fallback int) map[string]any {
	return map[string]any{"type": "integer", "enum": allowed, "default": fallback, "description": "Period in days, counted back from today."}
}

var toolDefinitions = func() []tool {
	tools := []tool{
		{
			Name: "get_today", Title: "Today",
			Description: "The user's day at a glance: recovery, sleep and effort scores (0-100) with HRV and resting heart rate against their 30-day baseline, last night's sleep, today's steps, distance and heart zone minutes, their goals and their last five workouts. Start here.",
			InputSchema: schema(map[string]any{}),
		},
		{
			Name: "get_sleep", Title: "Sleep",
			Description: "Sleep over a period: every night with stages, bed and wake times, efficiency and the sleep score with its breakdown, average sleep, net sleep debt, bedtime regularity, the suggested bedtime for tonight, the usual range of each stage and key takeaways. Nights flagged partial (under 3 h recorded) are left out of averages.",
			InputSchema: schema(map[string]any{"days": daysProp(insightDays, 14)}),
		},
		{
			Name: "get_recovery", Title: "Recovery",
			Description: "Daily recovery score over a period with the sleep and effort that led to it, plus HRV, resting heart rate, breathing rate, SpO2 and skin temperature against the user's 60-day normal range, and key takeaways.",
			InputSchema: schema(map[string]any{"days": daysProp(insightDays, 30)}),
		},
		{
			Name: "get_activity", Title: "Activity",
			Description: "Steps, heart zone minutes and effort per day over a period, the training load ratio (acute 7 days vs chronic 28 days), time per sport and key takeaways.",
			InputSchema: schema(map[string]any{"days": daysProp(insightDays, 14)}),
		},
		{
			Name: "get_daily_metrics", Title: "Daily metrics",
			Description: "Raw daily values, newest first: steps, distance, heart zone minutes, active calories, resting heart rate, HRV, breathing rate, SpO2 and skin temperature deviation. Use it to compute your own trends.",
			InputSchema: schema(map[string]any{"days": daysProp(listDays, 30)}),
		},
		{
			Name: "list_workouts", Title: "Workouts",
			Description: "Workouts over a period, newest first, with duration, distance, pace, heart rate, calories and elevation. Use workout_id with get_workout.",
			InputSchema: schema(map[string]any{
				"days":          daysProp(listDays, 30),
				"activity_type": map[string]any{"type": "string", "description": "Optional exact type, e.g. RUNNING, WALKING, RACKET_SPORTS."},
			}),
		},
		{
			Name: "get_workout", Title: "Workout details",
			Description: "One workout in detail: summary, splits per kilometre with pace and time spent in each heart rate zone. GPS coordinates are never shared.",
			InputSchema: schema(map[string]any{"workout_id": map[string]any{"type": "string", "format": "uuid", "description": "From list_workouts or get_today."}}, "workout_id"),
		},
		{
			Name: "get_profile", Title: "Profile and goals",
			Description: "The user's first name, birth date, sex, time zone and goals (sleep duration, steps, heart zone minutes).",
			InputSchema: schema(map[string]any{}),
		},
	}
	for i := range tools {
		tools[i].Annotations = map[string]any{
			"title": tools[i].Title, "readOnlyHint": true, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false,
		}
	}
	return tools
}()

type args struct {
	Days         *int   `json:"days"`
	ActivityType string `json:"activity_type"`
	WorkoutID    string `json:"workout_id"`
}

func pickDays(v *int, allowed []int, fallback int) (int, error) {
	if v == nil {
		return fallback, nil
	}
	if !slices.Contains(allowed, *v) {
		return 0, argError(fmt.Sprintf("days must be one of %v", allowed))
	}
	return *v, nil
}

func (s *Service) callTool(ctx context.Context, id Identity, name string, raw json.RawMessage) map[string]any {
	var a args
	if len(raw) > 0 && string(raw) != "null" {
		err := json.Unmarshal(raw, &a)
		if err != nil {
			return toolError("The arguments are not valid JSON for this tool.")
		}
	}
	out, err := s.runTool(ctx, id, name, a)
	if err != nil {
		return toolError(s.toolErrorMessage(ctx, name, err))
	}
	text, err := json.MarshalIndent(out, "", " ")
	if err != nil {
		return toolError("The data could not be encoded.")
	}
	return map[string]any{"content": []map[string]any{{"type": "text", "text": string(text)}}, "isError": false}
}

func (s *Service) runTool(ctx context.Context, id Identity, name string, a args) (any, error) {
	user := id.UserID
	switch name {
	case "get_today":
		return s.data.Today(ctx, user)
	case "get_profile":
		return s.data.Profile(ctx, user)
	case "get_sleep", "get_recovery", "get_activity":
		fallback := 14
		if name == "get_recovery" {
			fallback = 30
		}
		days, err := pickDays(a.Days, insightDays, fallback)
		if err != nil {
			return nil, err
		}
		switch name {
		case "get_sleep":
			return s.data.Sleep(ctx, user, days)
		case "get_recovery":
			return s.data.Recovery(ctx, user, days)
		}
		return s.data.Activity(ctx, user, days)
	case "get_daily_metrics", "list_workouts":
		days, err := pickDays(a.Days, listDays, 30)
		if err != nil {
			return nil, err
		}
		if name == "list_workouts" {
			return s.data.Workouts(ctx, user, days, a.ActivityType)
		}
		return s.data.DailyMetrics(ctx, user, days)
	case "get_workout":
		workoutID, err := uuid.Parse(a.WorkoutID)
		if err != nil {
			return nil, errUnknownWorkout
		}
		return s.data.Workout(ctx, user, workoutID)
	}
	return nil, fmt.Errorf("unknown tool %s", name)
}

var errUnknownWorkout = errors.New("unknown workout")

type argError string

func (e argError) Error() string { return string(e) }

func (s *Service) toolErrorMessage(ctx context.Context, name string, err error) string {
	switch {
	case errors.Is(err, errUnknownWorkout), errors.Is(err, health.ErrWorkoutNotFound):
		return "No workout has this workout_id. Call list_workouts first."
	case errors.Is(err, context.Canceled), errors.Is(err, context.DeadlineExceeded):
		return "The request took too long. Try again."
	}
	if bad, ok := errors.AsType[argError](err); ok {
		return bad.Error()
	}
	s.log.ErrorContext(ctx, "mcp tool failed", "tool", name, "error", err)
	return "Aorta could not read this data right now. Try again in a moment."
}

func toolError(msg string) map[string]any {
	return map[string]any{"content": []map[string]any{{"type": "text", "text": "Error: " + msg}}, "isError": true}
}
