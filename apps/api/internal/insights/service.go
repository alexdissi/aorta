package insights

import (
	"aorta/internal/health"
	"aorta/internal/scores"
	"context"
	"time"
	"uuid"
)

type profile interface {
	Location(ctx context.Context, userID uuid.UUID) (*time.Location, error)
	ScoreGoals(ctx context.Context, userID uuid.UUID) (sleepMinutes, steps, zoneMinutes int, err error)
}

type Deps struct {
	Health  *health.Service
	Scores  *scores.Service
	Profile profile
	Now     func() time.Time
}

type Service struct {
	health  *health.Service
	scores  *scores.Service
	profile profile
	now     func() time.Time
}

func NewService(d Deps) *Service {
	return &Service{health: d.Health, scores: d.Scores, profile: d.Profile, now: d.Now}
}

func (s *Service) today(ctx context.Context, userID uuid.UUID) (time.Time, error) {
	loc, err := s.profile.Location(ctx, userID)
	if err != nil {
		return time.Time{}, err
	}
	return health.DateOf(s.now(), loc), nil
}

func span(today time.Time, days int) health.Range {
	return health.Range{From: today.AddDate(0, 0, -(days - 1)), To: today}
}

func (s *Service) Sleep(ctx context.Context, userID uuid.UUID, days int) (SleepOutput, error) {
	loc, err := s.profile.Location(ctx, userID)
	if err != nil {
		return SleepOutput{}, err
	}
	today := health.DateOf(s.now(), loc)
	goal, _, _, err := s.profile.ScoreGoals(ctx, userID)
	if err != nil {
		return SleepOutput{}, err
	}
	sessions, err := s.health.Sleep(ctx, userID, span(today, max(days, 31)+14))
	if err != nil {
		return SleepOutput{}, err
	}
	return computeSleep(sleepInput{Sessions: sessions, Goal: goal, Today: today, Days: days, Loc: loc}), nil
}

func (s *Service) Recovery(ctx context.Context, userID uuid.UUID, days int) (RecoveryOutput, error) {
	today, err := s.today(ctx, userID)
	if err != nil {
		return RecoveryOutput{}, err
	}
	healthDays, err := s.health.Days(ctx, userID, span(today, days+baselineDays))
	if err != nil {
		return RecoveryOutput{}, err
	}
	dayScores, err := s.scores.Range(ctx, userID, span(today, days))
	if err != nil {
		return RecoveryOutput{}, err
	}
	sessions, err := s.health.Sleep(ctx, userID, span(today, days))
	if err != nil {
		return RecoveryOutput{}, err
	}
	goal, _, _, err := s.profile.ScoreGoals(ctx, userID)
	if err != nil {
		return RecoveryOutput{}, err
	}
	return computeRecovery(recoveryInput{Days: healthDays, Scores: dayScores, Sessions: sessions, Goal: goal, Today: today, Range: days}), nil
}

func (s *Service) Activity(ctx context.Context, userID uuid.UUID, days int) (ActivityOutput, error) {
	today, err := s.today(ctx, userID)
	if err != nil {
		return ActivityOutput{}, err
	}
	_, steps, zone, err := s.profile.ScoreGoals(ctx, userID)
	if err != nil {
		return ActivityOutput{}, err
	}
	r := span(today, max(days, chronicDays))
	healthDays, err := s.health.Days(ctx, userID, r)
	if err != nil {
		return ActivityOutput{}, err
	}
	dayScores, err := s.scores.Range(ctx, userID, r)
	if err != nil {
		return ActivityOutput{}, err
	}
	workouts, err := s.health.Workouts(ctx, userID, span(today, days))
	if err != nil {
		return ActivityOutput{}, err
	}
	return computeActivity(activityInput{
		Days: healthDays, Scores: dayScores, Workouts: workouts, Goals: ActivityGoals{Steps: steps, ZoneMinutes: zone}, Today: today, Range: days,
	}), nil
}
