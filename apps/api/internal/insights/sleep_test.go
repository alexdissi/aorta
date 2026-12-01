package insights

import (
	"aorta/internal/health"
	"testing"
	"time"
)

func TestComputeSleepIgnoresIncompleteNights(t *testing.T) {
	paris, _ := time.LoadLocation("Europe/Paris")
	today := health.Date(2026, 12, 1)
	session := func(day time.Time, start string, minutes int) health.SleepSession {
		at, _ := time.ParseInLocation("2006-01-02 15:04", day.Format(time.DateOnly)+" "+start, paris)
		return health.SleepSession{ExternalID: day.Format(time.DateOnly), WakeDay: day, Start: at, End: at.Add(time.Duration(minutes) * time.Minute), MinutesAsleep: minutes}
	}
	in := sleepInput{
		Goal: 480, Today: today, Days: 3, Loc: paris,
		Sessions: []health.SleepSession{
			session(today, "00:00", 480),
			session(today.AddDate(0, 0, -1), "16:20", 90),
			session(today.AddDate(0, 0, -2), "02:40", 84),
		},
	}
	out := computeSleep(in)
	if out.AvgAsleep == nil || *out.AvgAsleep != 480 {
		t.Fatalf("a nap and a cut recording must not count in the average, got %v", out.AvgAsleep)
	}
	if out.Debt7 != 0 {
		t.Fatalf("incomplete nights must not create debt, got %v", out.Debt7)
	}
	if !out.Nights[0].Partial || !out.Nights[1].Partial || out.Nights[2].Partial {
		t.Fatalf("incomplete nights must be flagged: %+v", out.Nights)
	}
}
