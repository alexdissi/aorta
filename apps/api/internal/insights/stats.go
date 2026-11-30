package insights

import (
	"aorta/internal/health"
	"fmt"
	"math"
	"time"
)

type stats struct {
	mean float64
	sd   float64
	n    int
}

func statsOf(values []float64) (stats, bool) {
	if len(values) < 2 {
		return stats{}, false
	}
	var sum float64
	for _, v := range values {
		sum += v
	}
	mean := sum / float64(len(values))
	var sq float64
	for _, v := range values {
		sq += (v - mean) * (v - mean)
	}
	return stats{mean: mean, sd: math.Sqrt(sq / float64(len(values)-1)), n: len(values)}, true
}

func meanOf(values []float64) *float64 {
	if len(values) == 0 {
		return nil
	}
	var sum float64
	for _, v := range values {
		sum += v
	}
	return round1(sum / float64(len(values)))
}

func round1(v float64) *float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return nil
	}
	r := math.Round(v*10) / 10
	return &r
}

func roundPtr(v *float64) *float64 {
	if v == nil {
		return nil
	}
	return round1(*v)
}

func fromNoon(t time.Time, loc *time.Location) float64 {
	l := t.In(loc)
	m := float64(l.Hour()*60 + l.Minute())
	return math.Mod(m-720+1440, 1440)
}

func clockLabel(minutesFromNoon float64) string {
	m := (int(math.Round(minutesFromNoon)) + 720) % 1440
	if m < 0 {
		m += 1440
	}
	return fmt.Sprintf("%02d:%02d", m/60, m%60)
}

func dateKey(d time.Time) string {
	return d.Format(time.DateOnly)
}

func window(end time.Time, days int) []time.Time {
	out := make([]time.Time, days)
	for i := range days {
		out[i] = end.AddDate(0, 0, i-days+1)
	}
	return out
}

func mainNights(sessions []health.SleepSession) map[time.Time]health.SleepSession {
	out := map[time.Time]health.SleepSession{}
	for _, s := range sessions {
		if cur, ok := out[s.WakeDay]; !ok || s.MinutesAsleep > cur.MinutesAsleep {
			out[s.WakeDay] = s
		}
	}
	return out
}

type Band [2]float64

func bandOf(values []float64) *Band {
	s, ok := statsOf(values)
	if !ok || s.n < 5 {
		return nil
	}
	lo, hi := math.Max(s.mean-s.sd, 0), s.mean+s.sd
	return &Band{math.Round(lo*10) / 10, math.Round(hi*10) / 10}
}
