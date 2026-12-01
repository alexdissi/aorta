package stress

import (
	"aorta/internal/health"
	"context"
	"slices"
	"time"
	"uuid"
)

type profile interface {
	Location(ctx context.Context, userID uuid.UUID) (*time.Location, error)
	BirthDate(ctx context.Context, userID uuid.UUID) (*time.Time, error)
}

type Deps struct {
	Health  *health.Service
	Profile profile
	Now     func() time.Time
}

type Service struct {
	health  *health.Service
	profile profile
	now     func() time.Time
}

func NewService(d Deps) *Service {
	return &Service{health: d.Health, profile: d.Profile, now: d.Now}
}

func (s *Service) Today(ctx context.Context, userID uuid.UUID) (time.Time, error) {
	loc, err := s.profile.Location(ctx, userID)
	if err != nil {
		return time.Time{}, err
	}
	return health.DateOf(s.now(), loc), nil
}

func (s *Service) Range(ctx context.Context, userID uuid.UUID, from, to time.Time) ([]Day, error) {
	loc, err := s.profile.Location(ctx, userID)
	if err != nil {
		return nil, err
	}
	birth, err := s.profile.BirthDate(ctx, userID)
	if err != nil {
		return nil, err
	}
	all, err := s.health.MinuteDays(ctx, userID, health.Range{From: from.AddDate(0, 0, -sleepBaselineNights), To: to})
	if err != nil {
		return nil, err
	}
	var minutes []health.HeartRateDay
	for _, m := range all {
		if !m.Day.Before(from) {
			minutes = append(minutes, m)
		}
	}
	if len(minutes) == 0 {
		return []Day{}, nil
	}
	days, err := s.health.Days(ctx, userID, health.Range{From: from.AddDate(0, 0, -baselineDays), To: to})
	if err != nil {
		return nil, err
	}
	workouts, err := s.health.Workouts(ctx, userID, health.Range{From: from.AddDate(0, 0, -1), To: to})
	if err != nil {
		return nil, err
	}
	sleep, err := s.health.Sleep(ctx, userID, health.Range{From: from.AddDate(0, 0, -sleepBaselineNights), To: to.AddDate(0, 0, 1)})
	if err != nil {
		return nil, err
	}
	out := make([]Day, 0, len(minutes))
	for _, m := range minutes {
		var history []health.Day
		var today *health.Day
		for i, d := range days {
			switch {
			case d.Date.Equal(m.Day):
				today = &days[i]
			case d.Date.Before(m.Day) && !d.Date.Before(m.Day.AddDate(0, 0, -baselineDays)):
				history = append(history, d)
			}
		}
		out = append(out, Compute(Input{
			Day: m.Day, Location: loc, Minutes: m, Workouts: workouts, Sleep: sleep,
			History: history, Today: today, BirthDate: birth, SleepHR: sleepBaseline(all, sleep, loc, m.Day),
		}))
	}
	return out, nil
}

const (
	sleepBaselineNights = 14
	minSleepMinutes     = 300
)

func sleepBaseline(days []health.HeartRateDay, sessions []health.SleepSession, loc *time.Location, before time.Time) float64 {
	var asleep []float64
	for _, d := range days {
		if !d.Day.Before(before) || d.Day.Before(before.AddDate(0, 0, -sleepBaselineNights)) {
			continue
		}
		midnight := time.Date(d.Day.Year(), d.Day.Month(), d.Day.Day(), 0, 0, 0, 0, loc)
		for minute, bpm := range d.BPM {
			if bpm <= 0 {
				continue
			}
			at := midnight.Add(time.Duration(minute) * time.Minute)
			for _, s := range sessions {
				if !at.Before(s.Start) && at.Before(s.End) {
					asleep = append(asleep, float64(bpm))
					break
				}
			}
		}
	}
	if len(asleep) < minSleepMinutes {
		return 0
	}
	slices.Sort(asleep)
	return asleep[len(asleep)/2]
}
