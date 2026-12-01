package stress

import (
	"aorta/internal/health"
	"testing"
	"time"
)

func TestCompute(t *testing.T) {
	paris, _ := time.LoadLocation("Europe/Paris")
	day := health.Date(2026, 12, 1)
	midnight := time.Date(2026, 12, 1, 0, 0, 0, 0, paris)
	bpm := make([]int16, health.MinutesPerDay)
	steps := make([]int16, health.MinutesPerDay)
	for m := range 7 * 60 {
		bpm[m] = 52
	}
	for m := 9 * 60; m < 10*60; m++ {
		bpm[m] = 70
	}
	for m := 10 * 60; m < 10*60+30; m++ {
		bpm[m] = 98
	}
	for m := 12 * 60; m < 12*60+30; m++ {
		bpm[m] = 165
	}
	for m := 14 * 60; m < 14*60+20; m++ {
		bpm[m], steps[m] = 105, 100
	}
	resting, hrv := 60.0, 50.0
	var history []health.Day
	for i := 1; i <= 30; i++ {
		night := 45.0 + float64(i%3)*5
		history = append(history, health.Day{Date: day.AddDate(0, 0, -i), RestingHR: &resting, HrvMs: &night})
	}
	birth := time.Date(1998, 10, 21, 0, 0, 0, 0, time.UTC)
	run := health.Workout{Start: midnight.Add(12 * time.Hour), End: midnight.Add(12*time.Hour + 30*time.Minute)}
	night := health.SleepSession{Start: midnight.Add(-time.Hour), End: midnight.Add(7 * time.Hour)}

	out := Compute(Input{
		Day: day, Location: paris, Minutes: health.HeartRateDay{Day: day, BPM: bpm, Steps: steps},
		Workouts: []health.Workout{run}, Sleep: []health.SleepSession{night}, History: history,
		Today: &health.Day{Date: day, HrvMs: &hrv}, BirthDate: &birth,
	})
	if out.Active != 50 {
		t.Fatalf("the run, its cooldown and the walk must be left out, got %d active minutes", out.Active)
	}
	if out.Measured != 7*60+60+30 {
		t.Fatalf("unexpected measured minutes %d", out.Measured)
	}
	if out.Sleep == nil || *out.Sleep != 0 {
		t.Fatalf("a heart rate under the resting baseline during sleep is no stress, got %v", out.Sleep)
	}
	if out.HighMinutes != 30 || out.MidMinutes != 0 || out.LowMinutes != 7*60+60 {
		t.Fatalf("70 bpm is calm, 98 bpm at rest is high stress: low %d mid %d high %d", out.LowMinutes, out.MidMinutes, out.HighMinutes)
	}
	if out.Score == nil || *out.Score < 5 || *out.Score > 10 {
		t.Fatalf("a mostly calm day scores low, got %v", out.Score)
	}
	if out.Bins[12*4].State != StateActive || out.Bins[3*4].State != StateSleep {
		t.Fatalf("bins must mark activity and sleep")
	}

	low := 30.0
	stressed := Compute(Input{
		Day: day, Location: paris, Minutes: health.HeartRateDay{Day: day, BPM: bpm, Steps: steps},
		Workouts: []health.Workout{run}, Sleep: []health.SleepSession{night}, History: history,
		Today: &health.Day{Date: day, HrvMs: &low}, BirthDate: &birth,
	})
	if *stressed.Awake <= *out.Awake {
		t.Fatalf("a night with HRV far under its baseline must raise stress: %v vs %v, factors %v %v", *stressed.Awake, *out.Awake, stressed.HRVFactor, out.HRVFactor)
	}
}
