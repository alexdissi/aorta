package scores

import (
	"aorta/internal/health"
	"math"
	"time"
)

const (
	historyDays     = 30
	minBaselineDays = 7
	fallbackKcal    = 600
)

type Goals struct {
	SleepMinutes int
	Steps        int
	ZoneMinutes  int
}

type baseline struct {
	mean  float64
	sd    float64
	count int
}

func baselineOf(values []float64) (baseline, bool) {
	if len(values) == 0 {
		return baseline{}, false
	}
	var sum float64
	for _, v := range values {
		sum += v
	}
	mean := sum / float64(len(values))
	var variance float64
	for _, v := range values {
		variance += (v - mean) * (v - mean)
	}
	return baseline{mean: mean, sd: math.Sqrt(variance / float64(len(values))), count: len(values)}, true
}

func (b baseline) z(v float64) (float64, bool) {
	if b.count < minBaselineDays || b.sd <= 0 {
		return 0, false
	}
	return (v - b.mean) / b.sd, true
}

func clamp(v, lo, hi float64) float64 {
	return math.Max(lo, math.Min(hi, v))
}

func value(v *float64) (float64, bool) {
	if v == nil {
		return 0, false
	}
	return *v, true
}

func intValue(v *int) float64 {
	if v == nil {
		return 0
	}
	return float64(*v)
}

func effortScore(day health.Day, history []health.Day, g Goals) float64 {
	zone := clamp(intValue(day.ZoneMinutes)/math.Max(float64(g.ZoneMinutes), 1), 0, 1)
	var energies []float64
	for _, h := range history {
		if v, ok := value(h.ActiveKcal); ok && v > 0 {
			energies = append(energies, v)
		}
	}
	active, _ := value(day.ActiveKcal)
	energy := clamp(active/fallbackKcal, 0, 1)
	if b, ok := baselineOf(energies); ok {
		energy = clamp(active/math.Max(b.mean, 1), 0, 1)
	}
	steps := clamp(intValue(day.Steps)/math.Max(float64(g.Steps), 1), 0, 1)
	return clamp(zone*50+energy*30+steps*20, 0, 100)
}

func collect(history []health.Day, read func(health.Day) *float64) []float64 {
	var out []float64
	for _, h := range history {
		if v, ok := value(read(h)); ok {
			out = append(out, v)
		}
	}
	return out
}

func hrvOf(d health.Day) *float64     { return d.HrvMs }
func restingOf(d health.Day) *float64 { return d.RestingHR }

func recoveryScore(day health.Day, history []health.Day, sleep *float64) *float64 {
	type part struct{ score, weight float64 }
	var parts []part
	if v, ok := value(day.HrvMs); ok {
		if b, ok := baselineOf(collect(history, hrvOf)); ok {
			if z, ok := b.z(v); ok {
				parts = append(parts, part{clamp(0.5+z/4, 0, 1) * 100, 0.4})
			}
		}
	}
	if v, ok := value(day.RestingHR); ok {
		if b, ok := baselineOf(collect(history, restingOf)); ok {
			if z, ok := b.z(v); ok {
				parts = append(parts, part{clamp(0.5-z/4, 0, 1) * 100, 0.3})
			}
		}
	}
	if sleep != nil {
		parts = append(parts, part{*sleep, 0.3})
	}
	if len(parts) == 0 {
		return nil
	}
	var total, weighted float64
	for _, p := range parts {
		total += p.weight
		weighted += p.score * p.weight
	}
	r := clamp(weighted/total, 0, 100)
	return &r
}

type Driver struct {
	Value    *float64
	Baseline *float64
}

type DayScores struct {
	Date         time.Time
	Recovery     *float64
	Sleep        *float64
	SleepParts   *SleepParts
	Effort       *float64
	HRV          Driver
	RestingHR    Driver
	MinutesSleep *int
}

func driver(v *float64, history []health.Day, read func(health.Day) *float64) Driver {
	d := Driver{Value: v}
	if b, ok := baselineOf(collect(history, read)); ok && b.count >= minBaselineDays {
		mean := b.mean
		d.Baseline = &mean
	}
	return d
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

func compute(days []health.Day, sessions []health.SleepSession, g Goals, from, to time.Time) []DayScores {
	byDate := map[time.Time]health.Day{}
	for _, d := range days {
		byDate[d.Date] = d
	}
	nights := mainNights(sessions)
	var out []DayScores
	for d := from; !d.After(to); d = d.AddDate(0, 0, 1) {
		day, hasDay := byDate[d]
		night, hasNight := nights[d]
		if !hasDay && !hasNight {
			continue
		}
		history := make([]health.Day, 0, historyDays)
		for h := d.AddDate(0, 0, -historyDays); h.Before(d); h = h.AddDate(0, 0, 1) {
			if v, ok := byDate[h]; ok {
				history = append(history, v)
			}
		}
		s := DayScores{Date: d}
		if hasNight {
			parts := ScoreSleep(night, g.SleepMinutes, nights)
			minutes := night.MinutesAsleep
			s.Sleep, s.SleepParts, s.MinutesSleep = &parts.Score, &parts, &minutes
		}
		if hasDay {
			effort := effortScore(day, history, g)
			s.Effort = &effort
			s.Recovery = recoveryScore(day, history, s.Sleep)
			s.HRV = driver(day.HrvMs, history, hrvOf)
			s.RestingHR = driver(day.RestingHR, history, restingOf)
		} else if s.Sleep != nil {
			s.Recovery = recoveryScore(health.Day{}, history, s.Sleep)
		}
		out = append(out, s)
	}
	return out
}
