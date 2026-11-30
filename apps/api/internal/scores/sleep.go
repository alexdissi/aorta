package scores

import (
	"aorta/internal/health"
	"math"
	"sort"
	"time"
)

const (
	weightDuration   = 40
	weightDeep       = 15
	weightRem        = 15
	weightContinuity = 15
	weightTiming     = 15
	deepTarget       = 0.20
	remTarget        = 0.22
	timingWindow     = 14
	timingMinNights  = 5
	timingTolerance  = 120.0
	freeWakeBouts    = 2
	wakeBoutMinutes  = 2
	wakeBoutPenalty  = 0.1
)

type SleepParts struct {
	Score      float64
	Duration   float64
	Deep       float64
	Rem        float64
	Continuity float64
	Timing     *float64
	WakeBouts  int
	TimingDev  *float64
}

func midpoint(n health.SleepSession) float64 {
	mid := n.Start.Add(n.End.Sub(n.Start) / 2).UTC()
	return math.Mod(float64(mid.Hour()*60+mid.Minute())+12*60, 1440)
}

func wakeBouts(n health.SleepSession) int {
	count := 0
	for i, s := range n.Stages {
		if i == 0 || i == len(n.Stages)-1 || s.Kind != health.StageAwake {
			continue
		}
		if s.End.Sub(s.Start) >= wakeBoutMinutes*time.Minute {
			count++
		}
	}
	return count
}

func usualMidpoint(night health.SleepSession, nights map[time.Time]health.SleepSession) (float64, bool) {
	var mids []float64
	for d := night.WakeDay.AddDate(0, 0, -timingWindow); d.Before(night.WakeDay); d = d.AddDate(0, 0, 1) {
		if n, ok := nights[d]; ok {
			mids = append(mids, midpoint(n))
		}
	}
	if len(mids) < timingMinNights {
		return 0, false
	}
	sort.Float64s(mids)
	return mids[len(mids)/2], true
}

func ScoreSleep(night health.SleepSession, goalMinutes int, nights map[time.Time]health.SleepSession) SleepParts {
	asleep := float64(night.MinutesAsleep)
	ratio := asleep / math.Max(float64(goalMinutes), 1)
	p := SleepParts{Duration: clamp((ratio-0.5)/0.5, 0, 1) * weightDuration}
	if asleep > 0 {
		p.Deep = clamp(float64(night.MinutesDeep)/asleep/deepTarget, 0, 1) * weightDeep
		p.Rem = clamp(float64(night.MinutesRem)/asleep/remTarget, 0, 1) * weightRem
	}
	bed := night.End.Sub(night.Start).Minutes()
	efficiency := 0.0
	if bed > 0 {
		efficiency = asleep / bed
	}
	p.WakeBouts = wakeBouts(night)
	penalty := float64(max(p.WakeBouts-freeWakeBouts, 0)) * wakeBoutPenalty
	p.Continuity = clamp(clamp((efficiency-0.80)/0.15, 0, 1)-penalty, 0, 1) * weightContinuity
	total := p.Duration + p.Deep + p.Rem + p.Continuity
	if usual, ok := usualMidpoint(night, nights); ok {
		dev := math.Abs(midpoint(night) - usual)
		dev = math.Min(dev, 1440-dev)
		timing := clamp(1-dev/timingTolerance, 0, 1) * weightTiming
		p.Timing, p.TimingDev = &timing, &dev
		p.Score = clamp(total+timing, 0, 100)
		return p
	}
	p.Score = clamp(total*100/(100-weightTiming), 0, 100)
	return p
}

func MainNights(sessions []health.SleepSession) map[time.Time]health.SleepSession {
	return mainNights(sessions)
}
