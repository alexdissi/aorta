package health

import (
	"aorta/internal/platform/database"
	"context"
	"time"
	"uuid"
)

const (
	maxRangeDays       = 400
	heartRateRetention = 30
)

type Deps struct {
	Store *Store
	Tx    database.Transactor
	Now   func() time.Time
}

type Service struct {
	store *Store
	tx    database.Transactor
	now   func() time.Time
}

func NewService(d Deps) *Service {
	return &Service{store: d.Store, tx: d.Tx, now: d.Now}
}

type Range struct {
	From time.Time
	To   time.Time
}

func ParseRange(from, to string) (Range, error) {
	f, err := time.Parse(time.DateOnly, from)
	if err != nil {
		return Range{}, ErrInvalidRange
	}
	t, err := time.Parse(time.DateOnly, to)
	if err != nil || t.Before(f) || t.Sub(f) > maxRangeDays*24*time.Hour {
		return Range{}, ErrInvalidRange
	}
	return Range{From: f, To: t}, nil
}

func (s *Service) Write(ctx context.Context, userID, connectionID uuid.UUID, b Batch) error {
	if b.Empty() {
		return nil
	}
	return s.tx.InTx(ctx, func(ctx context.Context) error {
		return s.store.Write(ctx, userID, connectionID, b)
	})
}

func (s *Service) PruneHeartRate(ctx context.Context) error {
	return s.store.DeleteHeartRateBefore(ctx, DateOf(s.now(), time.UTC).AddDate(0, 0, -heartRateRetention))
}

func (s *Service) Days(ctx context.Context, userID uuid.UUID, r Range) ([]Day, error) {
	return s.store.Days(ctx, userID, r.From, r.To)
}

func (s *Service) Sleep(ctx context.Context, userID uuid.UUID, r Range) ([]SleepSession, error) {
	return s.store.Sleep(ctx, userID, r.From, r.To)
}

func (s *Service) Workouts(ctx context.Context, userID uuid.UUID, r Range) ([]Workout, error) {
	return s.store.Workouts(ctx, userID, r.From, r.To)
}

func (s *Service) HeartRate(ctx context.Context, userID uuid.UUID, day time.Time) (HeartRateDay, bool, error) {
	return s.store.HeartRate(ctx, userID, day)
}
