package insights

import (
	"aorta/internal/health"
	"aorta/internal/scores"
	"math"
	"time"
)

const baselineDays = 60

type RecoveryDay struct {
	Date     string `json:"date"`
	Recovery *int   `json:"recovery"`
	Sleep    *int   `json:"sleep"`
	Effort   *int   `json:"effort"`
}

type MetricPoint struct {
	Date  string   `json:"date"`
	Value *float64 `json:"value"`
}

type MetricOutput struct {
	Key    string        `json:"key"`
	Unit   string        `json:"unit"`
	Better string        `json:"better"`
	Points []MetricPoint `json:"points"`
	Mean   *float64      `json:"mean"`
	Lo     *float64      `json:"lo"`
	Hi     *float64      `json:"hi"`
	Latest *float64      `json:"latest"`
	Last7  *float64      `json:"last_7"`
	Prev7  *float64      `json:"prev_7"`
}

type RecoveryOutput struct {
	Days       []RecoveryDay  `json:"days"`
	Average    *float64       `json:"average"`
	High       int            `json:"high"`
	Moderate   int            `json:"moderate"`
	Low        int            `json:"low"`
	Metrics    []MetricOutput `json:"metrics"`
	Highlights []Highlight    `json:"highlights"`
}

type recoveryInput struct {
	Days     []health.Day
	Scores   []scores.DayScores
	Sessions []health.SleepSession
	Goal     int
	Today    time.Time
	Range    int
}

func rounded(v *float64) *int {
	if v == nil {
		return nil
	}
	r := int(math.Round(*v))
	return &r
}

type metric struct {
	key, unit, better string
	read              func(health.Day) *float64
}

var metrics = []metric{
	{"hrv", "ms", "up", func(d health.Day) *float64 { return d.HrvMs }},
	{"resting_hr", "bpm", "down", func(d health.Day) *float64 { return d.RestingHR }},
	{"respiratory_rate", "rpm", "stable", func(d health.Day) *float64 { return d.RespiratoryRate }},
	{"spo2", "%", "up", func(d health.Day) *float64 { return d.Spo2Percent }},
	{"skin_temp", "°C", "stable", func(d health.Day) *float64 {
		if d.SkinTempC == nil || d.SkinTempBaselineC == nil {
			return nil
		}
		v := *d.SkinTempC - *d.SkinTempBaselineC
		return &v
	}},
}

func values(byDate map[time.Time]health.Day, days []time.Time, read func(health.Day) *float64) []float64 {
	var out []float64
	for _, d := range days {
		if day, ok := byDate[d]; ok {
			if v := read(day); v != nil {
				out = append(out, *v)
			}
		}
	}
	return out
}

func computeRecovery(in recoveryInput) RecoveryOutput {
	byScore := map[time.Time]scores.DayScores{}
	for _, s := range in.Scores {
		byScore[s.Date] = s
	}
	byDate := map[time.Time]health.Day{}
	for _, d := range in.Days {
		byDate[d.Date] = d
	}
	out := RecoveryOutput{}
	var recoveries []float64
	for _, d := range window(in.Today, in.Range) {
		s := byScore[d]
		out.Days = append(out.Days, RecoveryDay{Date: dateKey(d), Recovery: rounded(s.Recovery), Sleep: rounded(s.Sleep), Effort: rounded(s.Effort)})
		if s.Recovery == nil {
			continue
		}
		recoveries = append(recoveries, *s.Recovery)
		switch {
		case *s.Recovery >= 67:
			out.High++
		case *s.Recovery >= 34:
			out.Moderate++
		default:
			out.Low++
		}
	}
	out.Average = meanOf(recoveries)

	for _, m := range metrics {
		mo := MetricOutput{Key: m.key, Unit: m.unit, Better: m.better}
		for _, d := range window(in.Today, in.Range) {
			var v *float64
			if day, ok := byDate[d]; ok {
				v = roundPtr(m.read(day))
			}
			mo.Points = append(mo.Points, MetricPoint{Date: dateKey(d), Value: v})
		}
		if s, ok := statsOf(values(byDate, window(in.Today.AddDate(0, 0, -1), baselineDays), m.read)); ok {
			mo.Mean, mo.Lo, mo.Hi = round1(s.mean), round1(s.mean-s.sd), round1(s.mean+s.sd)
		}
		for d := in.Today; !d.Before(in.Today.AddDate(0, 0, -baselineDays)); d = d.AddDate(0, 0, -1) {
			if day, ok := byDate[d]; ok && m.read(day) != nil {
				mo.Latest = roundPtr(m.read(day))
				break
			}
		}
		mo.Last7 = meanOf(values(byDate, window(in.Today, 7), m.read))
		mo.Prev7 = meanOf(values(byDate, window(in.Today.AddDate(0, 0, -7), 7), m.read))
		out.Metrics = append(out.Metrics, mo)
	}
	out.Highlights = recoveryHighlights(out, mainNights(in.Sessions), in.Goal)
	return out
}
