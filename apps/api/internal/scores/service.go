package scores

import (
	"aorta/internal/health"
	"context"
	"uuid"
)

type goals interface {
	ScoreGoals(ctx context.Context, userID uuid.UUID) (sleepMinutes, steps, zoneMinutes int, err error)
}

type Deps struct {
	Health *health.Service
	Goals  goals
}

type Service struct {
	health *health.Service
	goals  goals
}

func NewService(d Deps) *Service {
	return &Service{health: d.Health, goals: d.Goals}
}

func (s *Service) Range(ctx context.Context, userID uuid.UUID, r health.Range) ([]DayScores, error) {
	sleepMinutes, steps, zone, err := s.goals.ScoreGoals(ctx, userID)
	if err != nil {
		return nil, err
	}
	days, err := s.health.Days(ctx, userID, health.Range{From: r.From.AddDate(0, 0, -historyDays), To: r.To})
	if err != nil {
		return nil, err
	}
	sessions, err := s.health.Sleep(ctx, userID, health.Range{From: r.From.AddDate(0, 0, -timingWindow), To: r.To})
	if err != nil {
		return nil, err
	}
	return compute(days, sessions, Goals{SleepMinutes: sleepMinutes, Steps: steps, ZoneMinutes: zone}, r.From, r.To), nil
}
