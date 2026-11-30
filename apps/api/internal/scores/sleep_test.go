package scores

import (
	"aorta/internal/health"
	"testing"
	"time"
)

func night(day time.Time, bedHour, minutes, awake, deep, rem int) health.SleepSession {
	start := day.Add(time.Duration(bedHour-24) * time.Hour)
	return health.SleepSession{
		WakeDay: day, Start: start, End: start.Add(time.Duration(minutes+awake) * time.Minute),
		MinutesAsleep: minutes, MinutesAwake: awake, MinutesDeep: deep, MinutesRem: rem, MinutesLight: minutes - deep - rem,
	}
}

func TestScoreSleep(t *testing.T) {
	today := time.Date(2026, 11, 30, 0, 0, 0, 0, time.UTC)
	regular := map[time.Time]health.SleepSession{}
	for i := 1; i <= 14; i++ {
		d := today.AddDate(0, 0, -i)
		regular[d] = night(d, 23, 450, 20, 80, 100)
	}
	tests := []struct {
		name     string
		night    health.SleepSession
		history  map[time.Time]health.SleepSession
		min, max float64
	}{
		{"ideal night on schedule", night(today, 23, 480, 15, 96, 106), regular, 98, 100},
		{"goal met but low deep sleep", night(today, 23, 480, 15, 40, 106), regular, 85, 92},
		{"two hours later than usual", night(today, 25, 480, 15, 96, 106), regular, 84, 86},
		{"six hours with poor efficiency", night(today, 23, 360, 80, 60, 70), regular, 50, 62},
		{"no history drops timing and rescales", night(today, 23, 480, 15, 96, 106), nil, 98, 100},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := ScoreSleep(tt.night, 480, tt.history).Score
			if got < tt.min || got > tt.max {
				t.Fatalf("score = %.1f, want between %.0f and %.0f", got, tt.min, tt.max)
			}
		})
	}
}
