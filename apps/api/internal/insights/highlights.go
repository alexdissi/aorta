package insights

import (
	"aorta/internal/health"
	"math"
	"sort"
	"time"
)

type Tone string

const (
	ToneGood    Tone = "good"
	ToneWarn    Tone = "warn"
	ToneNeutral Tone = "neutral"
)

type Highlight struct {
	Key    string         `json:"key"`
	Tone   Tone           `json:"tone"`
	Values map[string]any `json:"values"`
}

const (
	minGroup = 3
	minGap   = 3
)

func weekdayOf(date string) int {
	d, _ := time.Parse(time.DateOnly, date)
	return int(d.Weekday())
}

func sleepHighlights(out SleepOutput) []Highlight {
	var h []Highlight
	if out.AvgAsleep != nil {
		diff := *out.AvgAsleep - float64(out.GoalMinutes)
		tone := ToneNeutral
		switch {
		case diff >= -15:
			tone = ToneGood
		case diff < -45:
			tone = ToneWarn
		}
		h = append(h, Highlight{Key: "sleep_vs_goal", Tone: tone, Values: map[string]any{"avg": math.Round(*out.AvgAsleep), "goal": out.GoalMinutes, "diff": math.Round(diff)}})
	}
	if out.ConsistencyMin != nil {
		tone, level := ToneGood, "regular"
		switch {
		case *out.ConsistencyMin > 60:
			tone, level = ToneWarn, "irregular"
		case *out.ConsistencyMin > 30:
			tone, level = ToneNeutral, "fair"
		}
		h = append(h, Highlight{Key: "regularity", Tone: tone, Values: map[string]any{"sd": math.Round(*out.ConsistencyMin), "level": level}})
	}
	sums, counts := map[int]float64{}, map[int]int{}
	for _, n := range out.Nights {
		if n.Asleep != nil && !n.Partial {
			w := weekdayOf(n.Date)
			sums[w] += float64(*n.Asleep)
			counts[w]++
		}
	}
	if len(counts) >= 5 && out.AvgAsleep != nil {
		shortest, best := -1, math.MaxFloat64
		for w, c := range counts {
			if avg := sums[w] / float64(c); c >= 2 && avg < best {
				shortest, best = w, avg
			}
		}
		if shortest >= 0 && *out.AvgAsleep-best >= 20 {
			h = append(h, Highlight{Key: "short_weekday", Tone: ToneNeutral, Values: map[string]any{"weekday": shortest, "avg": math.Round(best), "gap": math.Round(*out.AvgAsleep - best)}})
		}
	}
	if out.Debt7 >= 120 && out.SuggestedBedtime != nil {
		h = append(h, Highlight{Key: "sleep_debt", Tone: ToneWarn, Values: map[string]any{"debt": math.Round(out.Debt7), "bedtime": *out.SuggestedBedtime}})
	}
	return h
}

func recoveryHighlights(out RecoveryOutput, nights map[time.Time]health.SleepSession, goal int) []Highlight {
	var h []Highlight
	var last7, prev7 []float64
	for i, d := range out.Days {
		if d.Recovery == nil {
			continue
		}
		switch {
		case i >= len(out.Days)-7:
			last7 = append(last7, float64(*d.Recovery))
		case i >= len(out.Days)-14:
			prev7 = append(prev7, float64(*d.Recovery))
		}
	}
	if a, b := meanOf(last7), meanOf(prev7); a != nil && b != nil {
		delta := math.Round(*a - *b)
		tone := ToneNeutral
		if delta >= 5 {
			tone = ToneGood
		} else if delta <= -5 {
			tone = ToneWarn
		}
		h = append(h, Highlight{Key: "recovery_trend", Tone: tone, Values: map[string]any{"last": math.Round(*a), "delta": delta}})
	}
	var rested, short []float64
	for _, d := range out.Days {
		if d.Recovery == nil {
			continue
		}
		day, _ := time.Parse(time.DateOnly, d.Date)
		n, ok := nights[day]
		if !ok || n.MinutesAsleep < minNightMinutes {
			continue
		}
		if n.MinutesAsleep >= goal {
			rested = append(rested, float64(*d.Recovery))
		} else {
			short = append(short, float64(*d.Recovery))
		}
	}
	if len(rested) >= minGroup && len(short) >= minGroup && math.Abs(*meanOf(rested)-*meanOf(short)) >= minGap {
		a, b := *meanOf(rested), *meanOf(short)
		h = append(h, Highlight{Key: "sleep_effect", Tone: ToneNeutral, Values: map[string]any{"rested": math.Round(a), "short": math.Round(b), "gap": math.Round(a - b)}})
	}
	for _, m := range out.Metrics {
		if m.Last7 == nil || m.Lo == nil || m.Hi == nil || m.Mean == nil {
			continue
		}
		if *m.Last7 < *m.Lo || *m.Last7 > *m.Hi {
			above := *m.Last7 > *m.Hi
			good := (m.Better == "up" && above) || (m.Better == "down" && !above)
			tone := ToneWarn
			if good {
				tone = ToneGood
			}
			h = append(h, Highlight{Key: "vital_off", Tone: tone, Values: map[string]any{"metric": m.Key, "last": *m.Last7, "mean": *m.Mean, "above": above, "unit": m.Unit}})
		}
	}
	return h
}

func activityHighlights(out ActivityOutput, recoveryByDay map[time.Time]float64) []Highlight {
	var h []Highlight
	reached, counted := 0, 0
	for _, d := range out.Days {
		if d.Steps != nil {
			counted++
			if *d.Steps >= out.Goals.Steps {
				reached++
			}
		}
	}
	if counted > 0 {
		tone := ToneNeutral
		if reached*3 >= counted*2 {
			tone = ToneGood
		} else if reached*3 < counted {
			tone = ToneWarn
		}
		h = append(h, Highlight{Key: "steps_goal_days", Tone: tone, Values: map[string]any{"reached": reached, "days": counted, "goal": out.Goals.Steps}})
	}
	var weekly float64
	var seen int
	for _, d := range out.Days[max(len(out.Days)-7, 0):] {
		if d.ZoneMinutes != nil {
			weekly += float64(*d.ZoneMinutes)
			seen++
		}
	}
	if seen >= 5 {
		tone := ToneGood
		if weekly < 150 {
			tone = ToneWarn
		}
		h = append(h, Highlight{Key: "who_minutes", Tone: tone, Values: map[string]any{"minutes": math.Round(weekly)}})
	}
	var afterHard, afterEasy []float64
	for _, d := range out.Days {
		if d.Effort == nil {
			continue
		}
		day, _ := time.Parse(time.DateOnly, d.Date)
		next, ok := recoveryByDay[day.AddDate(0, 0, 1)]
		if !ok {
			continue
		}
		if *d.Effort >= 70 {
			afterHard = append(afterHard, next)
		} else {
			afterEasy = append(afterEasy, next)
		}
	}
	if len(afterHard) >= minGroup && len(afterEasy) >= minGroup && math.Abs(*meanOf(afterHard)-*meanOf(afterEasy)) >= minGap {
		a, b := *meanOf(afterHard), *meanOf(afterEasy)
		h = append(h, Highlight{Key: "effort_effect", Tone: ToneNeutral, Values: map[string]any{"hard": math.Round(a), "easy": math.Round(b), "gap": math.Round(b - a)}})
	}
	if len(out.ByType) > 0 {
		top := out.ByType[0]
		h = append(h, Highlight{Key: "top_activity", Tone: ToneNeutral, Values: map[string]any{"title": top.Title, "count": top.Count, "minutes": top.Minutes}})
	}
	return h
}

type TypeOutput struct {
	Type      string   `json:"type"`
	Title     string   `json:"title"`
	Count     int      `json:"count"`
	Minutes   int      `json:"minutes"`
	DistanceM *float64 `json:"distance_m"`
}

func byType(workouts []health.Workout, from, to time.Time) []TypeOutput {
	groups := map[string]*TypeOutput{}
	for _, w := range workouts {
		if w.Day.Before(from) || w.Day.After(to) {
			continue
		}
		key := "OTHER"
		if w.ActivityType != nil {
			key = *w.ActivityType
		}
		g, ok := groups[key]
		if !ok {
			title := key
			if w.DisplayName != nil {
				title = *w.DisplayName
			}
			g = &TypeOutput{Type: key, Title: title}
			groups[key] = g
		}
		g.Count++
		g.Minutes += workoutMinutes(w)
		if w.DistanceM != nil && *w.DistanceM >= 100 {
			total := *w.DistanceM
			if g.DistanceM != nil {
				total += *g.DistanceM
			}
			g.DistanceM = &total
		}
	}
	out := make([]TypeOutput, 0, len(groups))
	for _, g := range groups {
		if g.DistanceM != nil {
			g.DistanceM = round1(*g.DistanceM)
		}
		out = append(out, *g)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Minutes > out[j].Minutes })
	return out
}
