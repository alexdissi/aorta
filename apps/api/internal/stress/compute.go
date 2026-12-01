package stress

import (
	"aorta/internal/health"
	"math"
	"time"
)

const (
	cooldown        = 12 * time.Minute
	movingSteps     = 20
	movingWindow    = 2
	reserveAtMax    = 0.30
	hrvWeight       = 0.15
	hrvFactorMin    = 0.7
	hrvFactorMax    = 1.3
	baselineDays    = 60
	minBaseline     = 7
	minMeasured     = 60
	binMinutes      = 15
	defaultMaxHR    = 190.0
	lowUpTo         = 33
	mediumUpTo      = 66
	fallbackResting = 60.0
	restingFloor    = 35.0
	tanakaIntercept = 208.0
	tanakaPerYear   = 0.7
)

type State string

const (
	StateRest     State = "rest"
	StateSleep    State = "sleep"
	StateActive   State = "active"
	StateNoSignal State = "none"
)

type Bin struct {
	Score *float64
	State State
}

type Day struct {
	Date        time.Time
	Score       *float64
	Awake       *float64
	Sleep       *float64
	Peak        *float64
	Lowest      *float64
	LowMinutes  int
	MidMinutes  int
	HighMinutes int
	Measured    int
	Active      int
	Bins        []Bin
	RestingHR   float64
	MaxHR       float64
	HRVFactor   float64
}

type Input struct {
	Day       time.Time
	Location  *time.Location
	Minutes   health.HeartRateDay
	Workouts  []health.Workout
	Sleep     []health.SleepSession
	History   []health.Day
	Today     *health.Day
	BirthDate *time.Time
	SleepHR   float64
}

func maxHR(birth *time.Time, day time.Time) float64 {
	if birth == nil {
		return defaultMaxHR
	}
	age := day.Sub(*birth).Hours() / 24 / 365.25
	return tanakaIntercept - tanakaPerYear*age
}

func meanSD(values []float64) (float64, float64) {
	var sum float64
	for _, v := range values {
		sum += v
	}
	mean := sum / float64(len(values))
	var variance float64
	for _, v := range values {
		variance += (v - mean) * (v - mean)
	}
	return mean, math.Sqrt(variance / float64(len(values)))
}

func restingBaseline(history []health.Day) float64 {
	var values []float64
	for _, d := range history {
		if d.RestingHR != nil {
			values = append(values, *d.RestingHR)
		}
	}
	if len(values) < minBaseline {
		return fallbackResting
	}
	mean, _ := meanSD(values)
	return math.Max(mean, restingFloor)
}

func hrvFactor(history []health.Day, today *health.Day) float64 {
	if today == nil || today.HrvMs == nil || *today.HrvMs <= 0 {
		return 1
	}
	var logs []float64
	for _, d := range history {
		if d.HrvMs != nil && *d.HrvMs > 0 {
			logs = append(logs, math.Log(*d.HrvMs))
		}
	}
	if len(logs) < minBaseline {
		return 1
	}
	mean, sd := meanSD(logs)
	if sd == 0 {
		return 1
	}
	z := (math.Log(*today.HrvMs) - mean) / sd
	return math.Max(hrvFactorMin, math.Min(hrvFactorMax, 1-hrvWeight*z))
}

func inAny(t time.Time, spans [][2]time.Time) bool {
	for _, s := range spans {
		if !t.Before(s[0]) && t.Before(s[1]) {
			return true
		}
	}
	return false
}

func moving(steps []int16, minute int) bool {
	if len(steps) != health.MinutesPerDay {
		return false
	}
	total := 0
	for k := max(0, minute-movingWindow); k <= min(health.MinutesPerDay-1, minute+movingWindow); k++ {
		total += int(steps[k])
	}
	return total >= movingSteps
}

func minuteScore(bpm, resting, reserve, factor float64) float64 {
	raw := (bpm - resting) / (reserveAtMax * reserve)
	return math.Max(0, math.Min(1, raw)) * 100 * factor
}

func mean(values []float64) *float64 {
	if len(values) == 0 {
		return nil
	}
	var sum float64
	for _, v := range values {
		sum += v
	}
	m := math.Min(100, sum/float64(len(values)))
	return &m
}

func Compute(in Input) Day {
	resting := restingBaseline(in.History)
	if in.SleepHR > 0 {
		resting = in.SleepHR
	}
	top := maxHR(in.BirthDate, in.Day)
	reserve := math.Max(top-resting, 40)
	factor := hrvFactor(in.History, in.Today)
	out := Day{Date: in.Day, RestingHR: resting, MaxHR: top, HRVFactor: factor}

	var activity, asleep [][2]time.Time
	for _, w := range in.Workouts {
		activity = append(activity, [2]time.Time{w.Start, w.End.Add(cooldown)})
	}
	for _, s := range in.Sleep {
		asleep = append(asleep, [2]time.Time{s.Start, s.End})
	}

	midnight := time.Date(in.Day.Year(), in.Day.Month(), in.Day.Day(), 0, 0, 0, 0, in.Location)
	var all, awake, sleeping []float64
	binScores := make([][]float64, health.MinutesPerDay/binMinutes)
	binActive := make([]int, len(binScores))
	binSleep := make([]int, len(binScores))
	for minute, bpm := range in.Minutes.BPM {
		if bpm <= 0 {
			continue
		}
		at := midnight.Add(time.Duration(minute) * time.Minute)
		bin := minute / binMinutes
		if inAny(at, activity) || moving(in.Minutes.Steps, minute) {
			out.Active++
			binActive[bin]++
			continue
		}
		score := math.Min(100, minuteScore(float64(bpm), resting, reserve, factor))
		all = append(all, score)
		binScores[bin] = append(binScores[bin], score)
		switch {
		case score <= lowUpTo:
			out.LowMinutes++
		case score <= mediumUpTo:
			out.MidMinutes++
		default:
			out.HighMinutes++
		}
		if inAny(at, asleep) {
			sleeping = append(sleeping, score)
			binSleep[bin]++
		} else {
			awake = append(awake, score)
		}
	}
	out.Measured = len(all)

	out.Bins = make([]Bin, len(binScores))
	for i, scores := range binScores {
		switch {
		case len(scores) > 0:
			state := StateRest
			if binSleep[i]*2 >= len(scores) {
				state = StateSleep
			}
			out.Bins[i] = Bin{Score: mean(scores), State: state}
			if out.Peak == nil || *out.Bins[i].Score > *out.Peak {
				out.Peak = out.Bins[i].Score
			}
			if out.Lowest == nil || *out.Bins[i].Score < *out.Lowest {
				out.Lowest = out.Bins[i].Score
			}
		case binActive[i] > 0:
			out.Bins[i] = Bin{State: StateActive}
		default:
			out.Bins[i] = Bin{State: StateNoSignal}
		}
	}

	if out.Measured < minMeasured {
		return out
	}
	out.Score, out.Awake, out.Sleep = mean(all), mean(awake), mean(sleeping)
	return out
}
