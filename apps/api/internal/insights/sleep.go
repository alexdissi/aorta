package insights

import (
	"aorta/internal/health"
	"aorta/internal/scores"
	"math"
	"time"
)

type NightOutput struct {
	Date       string                   `json:"date"`
	Asleep     *int                     `json:"asleep"`
	Awake      *int                     `json:"awake"`
	Deep       *int                     `json:"deep"`
	Rem        *int                     `json:"rem"`
	Light      *int                     `json:"light"`
	Efficiency *float64                 `json:"efficiency"`
	Score      *int                     `json:"score"`
	Parts      *scores.SleepPartsOutput `json:"parts"`
	Partial    bool                     `json:"partial"`
	Bed        *string                  `json:"bed"`
	Wake       *string                  `json:"wake"`
}

type TypicalOutput struct {
	Asleep     *Band `json:"asleep"`
	Deep       *Band `json:"deep"`
	Rem        *Band `json:"rem"`
	Light      *Band `json:"light"`
	Awake      *Band `json:"awake"`
	Efficiency *Band `json:"efficiency"`
}

type SleepOutput struct {
	GoalMinutes      int           `json:"goal_minutes"`
	Nights           []NightOutput `json:"nights"`
	AvgAsleep        *float64      `json:"avg_asleep"`
	AvgBed           *string       `json:"avg_bed"`
	AvgWake          *string       `json:"avg_wake"`
	ConsistencyMin   *float64      `json:"consistency_minutes"`
	Debt7            float64       `json:"debt_7"`
	DebtNights       int           `json:"debt_nights"`
	Bank14           float64       `json:"bank_14"`
	SuggestedBedtime *string       `json:"suggested_bedtime"`
	Typical          TypicalOutput `json:"typical"`
	Highlights       []Highlight   `json:"highlights"`
}

type sleepInput struct {
	Sessions []health.SleepSession
	Goal     int
	Today    time.Time
	Days     int
	Loc      *time.Location
}

func efficiency(n health.SleepSession) float64 {
	bed := n.End.Sub(n.Start).Minutes()
	if bed <= 0 {
		return 0
	}
	return math.Min(float64(n.MinutesAsleep)/bed, 1) * 100
}

func ptr[T any](v T) *T { return &v }

const minNightMinutes = 180

func complete(n health.SleepSession) bool {
	return n.MinutesAsleep >= minNightMinutes
}

func completeNights(all map[time.Time]health.SleepSession) map[time.Time]health.SleepSession {
	out := make(map[time.Time]health.SleepSession, len(all))
	for day, n := range all {
		if complete(n) {
			out[day] = n
		}
	}
	return out
}

func computeSleep(in sleepInput) SleepOutput {
	all := mainNights(in.Sessions)
	nights := completeNights(all)
	out := SleepOutput{GoalMinutes: in.Goal}

	for _, d := range window(in.Today, in.Days) {
		n, ok := all[d]
		if !ok {
			out.Nights = append(out.Nights, NightOutput{Date: dateKey(d)})
			continue
		}
		parts := scores.ScoreSleep(n, in.Goal, nights)
		score := int(math.Round(parts.Score))
		out.Nights = append(out.Nights, NightOutput{
			Date: dateKey(d), Asleep: ptr(n.MinutesAsleep), Awake: ptr(n.MinutesAwake), Deep: ptr(n.MinutesDeep),
			Rem: ptr(n.MinutesRem), Light: ptr(n.MinutesLight), Efficiency: round1(efficiency(n)), Score: &score, Parts: scores.PartsOutput(&parts),
			Bed: ptr(clockLabel(fromNoon(n.Start, in.Loc))), Wake: ptr(clockLabel(fromNoon(n.End, in.Loc))),
			Partial: !complete(n),
		})
	}

	var asleep, beds, wakes, awake []float64
	for _, d := range window(in.Today, in.Days) {
		if n, ok := nights[d]; ok {
			asleep = append(asleep, float64(n.MinutesAsleep))
			beds = append(beds, fromNoon(n.Start, in.Loc))
		}
	}
	out.AvgAsleep = meanOf(asleep)
	if m := meanOf(beds); m != nil {
		out.AvgBed = ptr(clockLabel(*m))
	}
	if s, ok := statsOf(beds); ok && s.n >= 5 {
		out.ConsistencyMin = round1(s.sd)
	}

	for _, d := range window(in.Today, 7) {
		if n, ok := nights[d]; ok {
			out.Debt7 += float64(in.Goal - n.MinutesAsleep)
			out.DebtNights++
		}
	}
	out.Debt7 = math.Max(out.Debt7, 0)
	for _, d := range window(in.Today, 14) {
		if n, ok := nights[d]; ok {
			out.Bank14 += float64(n.MinutesAsleep - in.Goal)
			wakes = append(wakes, fromNoon(n.End, in.Loc))
			awake = append(awake, float64(n.MinutesAwake))
		}
	}
	if m := meanOf(wakes); m != nil {
		out.AvgWake = ptr(clockLabel(*m))
		need := float64(in.Goal) + math.Min(out.Debt7/4, 60) + 30
		if a := meanOf(awake); a != nil {
			need = float64(in.Goal) + math.Min(out.Debt7/4, 60) + *a
		}
		out.SuggestedBedtime = ptr(clockLabel(*m - need))
	}

	var pAsleep, pDeep, pRem, pLight, pAwake, pEff []float64
	for _, d := range window(in.Today.AddDate(0, 0, -1), 30) {
		n, ok := nights[d]
		if !ok {
			continue
		}
		pAsleep = append(pAsleep, float64(n.MinutesAsleep))
		pAwake = append(pAwake, float64(n.MinutesAwake))
		pEff = append(pEff, efficiency(n))
		if n.MinutesDeep > 0 {
			pDeep = append(pDeep, float64(n.MinutesDeep))
		}
		if n.MinutesRem > 0 {
			pRem = append(pRem, float64(n.MinutesRem))
		}
		if n.MinutesLight > 0 {
			pLight = append(pLight, float64(n.MinutesLight))
		}
	}
	out.Typical = TypicalOutput{
		Asleep: bandOf(pAsleep), Deep: bandOf(pDeep), Rem: bandOf(pRem), Light: bandOf(pLight), Awake: bandOf(pAwake), Efficiency: bandOf(pEff),
	}
	out.Highlights = sleepHighlights(out)
	return out
}
