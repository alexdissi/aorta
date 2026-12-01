package googlehealth

import (
	"aorta/internal/connections"
	"aorta/internal/health"
	"context"
	"errors"
	"fmt"
	"math"
	"sort"
	"sync"
	"time"
)

const (
	minuteDaysIncremental = 2
	minuteDaysBackfill    = 7
	maxConcurrent         = 6
	rollupChunkDays       = 14
	heartChunkDays        = 7
)

type collector struct {
	api    *client
	token  string
	window health.Window
	first  time.Time
	end    time.Time

	mu       sync.Mutex
	days     map[time.Time]*health.Day
	sleep    []health.SleepSession
	workouts []health.Workout
	heart    []health.HeartRateDay
	partial  []string
	revoked  bool
	failures int
	tasks    int

	rawSteps *int
	rawZone  *int
}

func (c *collector) day(d time.Time) *health.Day {
	if v, ok := c.days[d]; ok {
		return v
	}
	v := &health.Day{Date: d}
	c.days[d] = v
	return v
}

func (c *collector) inWindow(d time.Time) bool {
	return !d.Before(c.first) && d.Before(c.end)
}

func (c *collector) iso(day time.Time) string {
	local := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, c.window.Location)
	return local.UTC().Format("2006-01-02T15:04:05.000Z")
}

func between(field, from, to string) string {
	return fmt.Sprintf(`%s >= "%s" AND %s < "%s"`, field, from, field, to)
}

type task struct {
	label string
	run   func(ctx context.Context) error
}

func (p *Provider) Pull(ctx context.Context, token string, w health.Window) (health.Pull, error) {
	c := &collector{
		api: p.api, token: token, window: w, first: w.First(), end: w.Today().AddDate(0, 0, 1),
		days: map[time.Time]*health.Day{},
	}
	tasks := c.rollupTasks()
	tasks = append(tasks, c.dailyTasks()...)
	tasks = append(tasks,
		task{"sleep", c.pullSleep},
		task{"exercise", c.pullWorkouts},
		task{"steps today", c.pullTodayCounts("steps")},
		task{"zone minutes today", c.pullTodayCounts("active-zone-minutes")},
	)
	for _, day := range c.minuteDays() {
		tasks = append(tasks, task{"minutes " + day.Format(time.DateOnly), c.pullMinutes(day)})
	}
	c.tasks = len(tasks)

	sem := make(chan struct{}, maxConcurrent)
	var wg sync.WaitGroup
	for _, t := range tasks {
		wg.Go(func() {
			sem <- struct{}{}
			defer func() { <-sem }()
			err := t.run(ctx)
			if err == nil {
				return
			}
			c.mu.Lock()
			defer c.mu.Unlock()
			c.failures++
			if errors.Is(err, connections.ErrGrantRevoked) {
				c.revoked = true
				return
			}
			c.partial = append(c.partial, t.label)
		})
	}
	wg.Wait()

	if c.revoked {
		return health.Pull{}, connections.ErrGrantRevoked
	}
	if err := ctx.Err(); err != nil {
		return health.Pull{}, err
	}
	if c.failures == c.tasks {
		return health.Pull{}, errors.New("every google health request failed")
	}
	return health.Pull{Batch: c.batch(), Partial: c.partial}, nil
}

func raise(current, raw *int) *int {
	if raw == nil || (current != nil && *current >= *raw) {
		return current
	}
	return raw
}

func (c *collector) batch() health.Batch {
	if c.rawSteps != nil || c.rawZone != nil {
		today := c.day(c.window.Today())
		today.Steps = bounded(raise(today.Steps, c.rawSteps), 0, 200000)
		today.ZoneMinutes = raise(today.ZoneMinutes, c.rawZone)
	}
	b := health.Batch{Sleep: c.sleep, Workouts: c.workouts, HeartRate: c.heart}
	for _, d := range c.days {
		b.Days = append(b.Days, *d)
	}
	sort.Slice(b.Days, func(i, j int) bool { return b.Days[i].Date.Before(b.Days[j].Date) })
	return b
}

func (c *collector) rollupTasks() []task {
	kinds := []struct {
		dataType string
		chunk    int
		apply    func(d *health.Day, v rollupPayload)
	}{
		{"steps", rollupChunkDays, func(d *health.Day, v rollupPayload) { d.Steps = bounded(v.CountSum.intPtr(), 0, 200000) }},
		{"distance", rollupChunkDays, func(d *health.Day, v rollupPayload) {
			if v.MillimetersSum.Valid {
				m := v.MillimetersSum.Value / 1000
				d.DistanceM = &m
			}
		}},
		{"active-zone-minutes", rollupChunkDays, func(d *health.Day, v rollupPayload) {
			moderate := int(math.Round(v.FatBurn.or(0)))
			vigorous := int(math.Round(v.Cardio.or(0) + v.Peak.or(0)))
			zone := moderate + 2*vigorous
			d.ModerateZoneMinutes, d.VigorousZoneMinutes, d.ZoneMinutes = &moderate, &vigorous, &zone
		}},
		{"active-energy-burned", rollupChunkDays, func(d *health.Day, v rollupPayload) { d.ActiveKcal = v.KcalSum.ptr() }},
		{"total-calories", rollupChunkDays, func(d *health.Day, v rollupPayload) { d.TotalKcal = v.KcalSum.ptr() }},
		{"heart-rate", heartChunkDays, func(d *health.Day, v rollupPayload) {
			d.AvgHR, d.MinHR, d.MaxHR = heartRate(v.BPMAvg), heartRate(v.BPMMin), heartRate(v.BPMMax)
		}},
	}
	var tasks []task
	for _, k := range kinds {
		for from := c.first; from.Before(c.end); from = from.AddDate(0, 0, k.chunk) {
			to := from.AddDate(0, 0, k.chunk)
			if to.After(c.end) {
				to = c.end
			}
			tasks = append(tasks, task{k.dataType, func(ctx context.Context) error {
				raw, err := c.api.rollup(ctx, c.token, k.dataType, from, to)
				if err != nil {
					return err
				}
				points := decodeRollups(k.dataType, raw)
				c.mu.Lock()
				defer c.mu.Unlock()
				for _, p := range points {
					if c.inWindow(p.Day) {
						k.apply(c.day(p.Day), p.Value)
					}
				}
				return nil
			}})
		}
	}
	return tasks
}

func (c *collector) dailyTasks() []task {
	kinds := []struct {
		dataType string
		apply    func(d *health.Day, v dailyPayload)
	}{
		{"daily-resting-heart-rate", func(d *health.Day, v dailyPayload) { d.RestingHR = heartRate(v.BPM) }},
		{"daily-heart-rate-variability", func(d *health.Day, v dailyPayload) { d.HrvMs = boundedFloat(v.HRV.ptr(), 0, 500) }},
		{"daily-respiratory-rate", func(d *health.Day, v dailyPayload) { d.RespiratoryRate = boundedFloat(v.Breaths.ptr(), 1, 80) }},
		{"daily-oxygen-saturation", func(d *health.Day, v dailyPayload) { d.Spo2Percent = boundedFloat(v.Oxygen.ptr(), 50, 100) }},
		{"daily-sleep-temperature-derivations", func(d *health.Day, v dailyPayload) {
			d.SkinTempC, d.SkinTempBaselineC = v.Temperature.ptr(), v.Baseline.ptr()
		}},
	}
	pageSize := max(c.window.Days, 30)
	var tasks []task
	for _, k := range kinds {
		tasks = append(tasks, task{k.dataType, func(ctx context.Context) error {
			raw, err := c.api.list(ctx, c.token, listQuery{DataType: k.dataType, PageSize: pageSize, MaxPages: 3})
			if err != nil {
				return err
			}
			points := decodePoints[dailyPayload](k.dataType, raw)
			c.mu.Lock()
			defer c.mu.Unlock()
			for _, p := range points {
				if d, ok := p.Value.Date.date(); ok && c.inWindow(d) {
					k.apply(c.day(d), p.Value)
				}
			}
			return nil
		}})
	}
	return tasks
}

func stageKind(api string) health.StageKind {
	switch api {
	case "DEEP":
		return health.StageDeep
	case "REM":
		return health.StageRem
	case "AWAKE", "RESTLESS":
		return health.StageAwake
	default:
		return health.StageLight
	}
}

func (c *collector) pullSleep(ctx context.Context) error {
	raw, err := c.api.list(ctx, c.token, listQuery{
		DataType: "sleep",
		Filter:   between("sleep.interval.end_time", c.iso(c.first), c.iso(c.end)),
		PageSize: 25,
		MaxPages: c.window.Days/25 + 2,
	})
	if err != nil {
		return err
	}
	var sessions []health.SleepSession
	for _, p := range decodePoints[sleepPayload]("sleep", raw) {
		v := p.Value
		if !v.Interval.EndTime.After(v.Interval.StartTime) {
			continue
		}
		wake := health.DateOf(v.Interval.EndTime, c.window.Location)
		if !c.inWindow(wake) {
			continue
		}
		s := health.SleepSession{
			ExternalID: p.Name, WakeDay: wake, Start: v.Interval.StartTime, End: v.Interval.EndTime,
		}
		if s.ExternalID == "" {
			s.ExternalID = fmt.Sprintf("sleep-%d", v.Interval.StartTime.Unix())
		}
		minutes := map[health.StageKind]int{}
		for _, st := range v.Stages {
			if !st.EndTime.After(st.StartTime) {
				continue
			}
			kind := stageKind(st.Type)
			minutes[kind] += int(st.EndTime.Sub(st.StartTime).Minutes())
			s.Stages = append(s.Stages, health.SleepStage{Start: st.StartTime, End: st.EndTime, Kind: kind})
		}
		s.MinutesLight, s.MinutesDeep, s.MinutesRem = minutes[health.StageLight], minutes[health.StageDeep], minutes[health.StageRem]
		s.MinutesAsleep = clampMinutes(int(v.Summary.MinutesAsleep.or(float64(s.MinutesLight + s.MinutesDeep + s.MinutesRem))))
		s.MinutesAwake = clampMinutes(int(v.Summary.MinutesAwake.or(float64(minutes[health.StageAwake]))))
		sessions = append(sessions, s)
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.sleep = sessions
	return nil
}

func (c *collector) pullWorkouts(ctx context.Context) error {
	raw, err := c.api.list(ctx, c.token, listQuery{DataType: "exercise", PageSize: 50, MaxPages: max(4, c.window.Days/7)})
	if err != nil {
		return err
	}
	var workouts []health.Workout
	for _, p := range decodePoints[exercisePayload]("exercise", raw) {
		v := p.Value
		day := health.DateOf(v.Interval.StartTime, c.window.Location)
		if !c.inWindow(day) || v.Interval.EndTime.Before(v.Interval.StartTime) {
			continue
		}
		w := health.Workout{
			ExternalID: p.Name, Day: day, Start: v.Interval.StartTime, End: v.Interval.EndTime,
			ActivityType: text(v.ExerciseType), DisplayName: text(v.DisplayName),
			ActiveSeconds: v.ActiveDuration.intPtr(), Kcal: v.MetricsSummary.CaloriesKcal.ptr(),
			Steps: v.MetricsSummary.Steps.intPtr(), AvgHR: heartRate(v.MetricsSummary.AverageHeartRate),
			MaxHR: heartRate(v.MetricsSummary.MaxHeartRate),
		}
		if w.ExternalID == "" {
			w.ExternalID = fmt.Sprintf("exercise-%d", v.Interval.StartTime.Unix())
		}
		if v.MetricsSummary.DistanceMillimeters.Valid {
			m := v.MetricsSummary.DistanceMillimeters.Value / 1000
			w.DistanceM = &m
		}
		decorate(&w, v)
		workouts = append(workouts, w)
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.workouts = workouts
	return nil
}

func (c *collector) todayBounds() (time.Time, string, string) {
	today := c.window.Today()
	midnight := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, c.window.Location)
	to := c.window.Now.Add(time.Minute)
	return midnight, midnight.UTC().Format("2006-01-02T15:04:05.000Z"), to.UTC().Format("2006-01-02T15:04:05.000Z")
}

func (c *collector) minuteDays() []time.Time {
	count := minuteDaysIncremental
	if c.window.Days > minuteDaysIncremental*5 {
		count = minuteDaysBackfill
	}
	today := c.window.Today()
	days := make([]time.Time, 0, count)
	for i := count - 1; i >= 0; i-- {
		days = append(days, today.AddDate(0, 0, -i))
	}
	return days
}

func (c *collector) dayBounds(day time.Time) (time.Time, string, string) {
	midnight := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, c.window.Location)
	end := midnight.AddDate(0, 0, 1)
	if end.After(c.window.Now) {
		end = c.window.Now.Add(time.Minute)
	}
	return midnight, midnight.UTC().Format("2006-01-02T15:04:05.000Z"), end.UTC().Format("2006-01-02T15:04:05.000Z")
}

func (c *collector) pullMinutes(day time.Time) func(ctx context.Context) error {
	return func(ctx context.Context) error {
		midnight, from, to := c.dayBounds(day)
		raw, err := c.api.list(ctx, c.token, listQuery{
			DataType: "heart-rate", Filter: between("heart_rate.sample_time.physical_time", from, to), PageSize: 10000, MaxPages: 6,
		})
		if err != nil {
			return err
		}
		var sum, count [health.MinutesPerDay]float64
		for _, p := range decodePoints[heartRatePayload]("heart-rate", raw) {
			minute := int(p.Value.SampleTime.PhysicalTime.Sub(midnight).Minutes())
			bpm := p.Value.BPM.or(0)
			if minute < 0 || minute >= health.MinutesPerDay || bpm < 20 || bpm > 250 {
				continue
			}
			sum[minute] += bpm
			count[minute]++
		}
		bpm := make([]int16, health.MinutesPerDay)
		seen := false
		for i := range bpm {
			if count[i] > 0 {
				bpm[i] = int16(math.Round(sum[i] / count[i]))
				seen = true
			}
		}
		if !seen {
			return nil
		}
		stepsRaw, err := c.api.list(ctx, c.token, listQuery{
			DataType: "steps", Filter: between("steps.interval.start_time", from, to), PageSize: 1000, MaxPages: 20,
		})
		var steps []int16
		if err == nil {
			steps = spreadSteps(decodePoints[intervalCountPayload]("steps", stepsRaw), midnight)
		}
		c.mu.Lock()
		defer c.mu.Unlock()
		c.heart = append(c.heart, health.HeartRateDay{Day: day, BPM: bpm, Steps: steps})
		return nil
	}
}

func spreadSteps(points []point[intervalCountPayload], midnight time.Time) []int16 {
	var perMinute [health.MinutesPerDay]float64
	for _, p := range points {
		start, end := p.Value.Interval.StartTime, p.Value.Interval.EndTime
		total := p.Value.Count.or(0)
		if total <= 0 || !end.After(start) {
			continue
		}
		span := end.Sub(start).Minutes()
		for t := start; t.Before(end); t = t.Add(time.Minute) {
			minute := int(t.Sub(midnight).Minutes())
			if minute >= 0 && minute < health.MinutesPerDay {
				perMinute[minute] += total / math.Max(span, 1)
			}
		}
	}
	out := make([]int16, health.MinutesPerDay)
	for i, v := range perMinute {
		out[i] = int16(min(math.Round(v), 32767))
	}
	return out
}

func (c *collector) pullTodayCounts(dataType string) func(ctx context.Context) error {
	return func(ctx context.Context) error {
		_, from, to := c.todayBounds()
		field := unionField(dataType) + ".interval.start_time"
		raw, err := c.api.list(ctx, c.token, listQuery{DataType: dataType, Filter: between(field, from, to), PageSize: 1000, MaxPages: 10})
		if err != nil {
			return err
		}
		total := 0.0
		for _, p := range decodePoints[intervalCountPayload](dataType, raw) {
			if dataType == "steps" {
				total += p.Value.Count.or(0)
				continue
			}
			minutes := p.Value.ActiveZoneMinutes.or(0)
			if p.Value.HeartRateZone != "FAT_BURN" {
				minutes *= 2
			}
			total += minutes
		}
		sum := int(math.Round(total))
		c.mu.Lock()
		defer c.mu.Unlock()
		if dataType == "steps" {
			c.rawSteps = &sum
		} else {
			c.rawZone = &sum
		}
		return nil
	}
}

func unionField(dataType string) string {
	out := []byte(dataType)
	for i, b := range out {
		if b == '-' {
			out[i] = '_'
		}
	}
	return string(out)
}

func heartRate(n num) *float64 {
	if !n.Valid {
		return nil
	}
	return boundedFloat(new(math.Round(n.Value)), 20, 250)
}

func boundedFloat(v *float64, lo, hi float64) *float64 {
	if v == nil || *v < lo || *v > hi {
		return nil
	}
	return v
}

func bounded(v *int, lo, hi int) *int {
	if v == nil || *v < lo || *v > hi {
		return nil
	}
	return v
}

func clampMinutes(v int) int {
	return min(max(v, 0), health.MinutesPerDay)
}

func text(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func decorate(w *health.Workout, v exercisePayload) {
	w.HasGPS = v.ExerciseMetadata.HasGPS
	if g := v.MetricsSummary.ElevationGainMillimeters; g.Valid {
		m := g.Value / 1000
		w.ElevationM = &m
	}
	if z := v.MetricsSummary.HeartRateZoneDurations; z != nil {
		w.Zones = &health.Zones{
			LightSeconds: int(z.Light.Value), ModerateSeconds: int(z.Moderate.Value),
			VigorousSeconds: int(z.Vigorous.Value), PeakSeconds: int(z.Peak.Value),
		}
	}
	for _, sp := range v.Splits {
		if sp.SplitType != "" && sp.SplitType != "DISTANCE" {
			continue
		}
		if !sp.ActiveDuration.Valid || !sp.MetricsSummary.DistanceMillimeters.Valid {
			continue
		}
		w.Splits = append(w.Splits, health.Split{
			DistanceM: sp.MetricsSummary.DistanceMillimeters.Value / 1000, ActiveSeconds: sp.ActiveDuration.Value,
		})
	}
}
