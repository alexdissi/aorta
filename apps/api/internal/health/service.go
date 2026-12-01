package health

import (
	"aorta/internal/platform/database"
	"context"
	"slices"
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

const minWorkout = time.Minute

func (s *Service) Workouts(ctx context.Context, userID uuid.UUID, r Range) ([]Workout, error) {
	list, err := s.store.Workouts(ctx, userID, r.From.AddDate(0, 0, -1), r.To.AddDate(0, 0, 1))
	if err != nil {
		return nil, err
	}
	out := make([]Workout, 0, len(list))
	for _, w := range MergeDuplicates(list) {
		if w.End.Sub(w.Start) >= minWorkout && !w.Day.Before(r.From) && !w.Day.After(r.To) {
			out = append(out, w)
		}
	}
	return out, nil
}

func (s *Service) Workout(ctx context.Context, userID, id uuid.UUID) (Workout, *Route, error) {
	w, route, err := s.store.Workout(ctx, userID, id)
	if err != nil {
		return Workout{}, nil, err
	}
	nearby, err := s.store.Workouts(ctx, userID, w.Day.AddDate(0, 0, -1), w.Day.AddDate(0, 0, 1))
	if err != nil {
		return Workout{}, nil, err
	}
	for _, merged := range MergeDuplicates(nearby) {
		if !slices.Contains(merged.Members, id) {
			continue
		}
		var routes []*Route
		for _, member := range merged.Members {
			if member == id {
				routes = append(routes, route)
				continue
			}
			_, r, err := s.store.Workout(ctx, userID, member)
			if err != nil {
				return Workout{}, nil, err
			}
			routes = append(routes, r)
		}
		merged.ID = w.ID
		return merged, richestRoute(routes), nil
	}
	return w, route, nil
}

func richestRoute(routes []*Route) *Route {
	var best *Route
	score := func(r *Route) int {
		n := len(r.Samples.Seconds)
		if len(r.Samples.Cadence) > 0 {
			n += 1 << 20
		}
		return n
	}
	for _, r := range routes {
		if r != nil && (best == nil || score(r) > score(best)) {
			best = r
		}
	}
	return best
}

func (s *Service) PendingRoutes(ctx context.Context, connectionID uuid.UUID, limit int) ([]PendingRoute, error) {
	return s.store.PendingRoutes(ctx, connectionID, limit)
}

func (s *Service) SaveRoute(ctx context.Context, connectionID uuid.UUID, p PendingRoute, route Route) error {
	return s.store.SaveRoute(ctx, connectionID, p, route)
}

func (s *Service) MarkRouteUnavailable(ctx context.Context, connectionID uuid.UUID, externalID string) error {
	return s.store.MarkRouteUnavailable(ctx, connectionID, externalID)
}

func (s *Service) MinuteDays(ctx context.Context, userID uuid.UUID, r Range) ([]HeartRateDay, error) {
	return s.store.MinuteDays(ctx, userID, r.From, r.To)
}

func (s *Service) HeartRate(ctx context.Context, userID uuid.UUID, day time.Time) (HeartRateDay, bool, error) {
	return s.store.HeartRate(ctx, userID, day)
}
