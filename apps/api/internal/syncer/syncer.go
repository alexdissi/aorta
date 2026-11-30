package syncer

import (
	"aorta/internal/connections"
	"aorta/internal/health"
	"context"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"time"
	"uuid"
)

const (
	every           = 20 * time.Minute
	stale           = 15 * time.Minute
	tick            = time.Minute
	claimLimit      = 5
	backfillDays    = 180
	incrementalDays = 10
	runTimeout      = 10 * time.Minute
	pruneEvery      = time.Hour
	routesPerRun    = 20
)

const (
	reasonReauth      = "reauth_required"
	reasonUnavailable = "provider_unavailable"
	reasonStorage     = "storage_failed"
)

type Puller interface {
	Pull(ctx context.Context, token string, w health.Window) (health.Pull, error)
}

type RouteFetcher interface {
	Route(ctx context.Context, token, externalID string) (health.Route, error)
}

type timezones interface {
	Location(ctx context.Context, userID uuid.UUID) (*time.Location, error)
}

type Deps struct {
	Connections *connections.Service
	Health      *health.Service
	Timezones   timezones
	Pullers     map[string]Puller
	Log         *slog.Logger
	Now         func() time.Time
	Inline      bool
}

type Service struct {
	conns   *connections.Service
	health  *health.Service
	tz      timezones
	pullers map[string]Puller
	log     *slog.Logger
	now     func() time.Time
	inline  bool
	running sync.WaitGroup
}

func NewService(d Deps) *Service {
	return &Service{
		conns: d.Connections, health: d.Health, tz: d.Timezones, pullers: d.Pullers,
		log: d.Log.With("module", "syncer"), now: d.Now, inline: d.Inline,
	}
}

func (s *Service) Run(ctx context.Context) {
	ticker := time.NewTicker(tick)
	defer ticker.Stop()
	lastPrune := time.Time{}
	for {
		s.runDue(ctx)
		if s.now().Sub(lastPrune) > pruneEvery {
			err := s.health.PruneHeartRate(ctx)
			if err != nil && ctx.Err() == nil {
				s.log.ErrorContext(ctx, "prune heart rate", "error", err)
			}
			lastPrune = s.now()
		}
		select {
		case <-ctx.Done():
			s.running.Wait()
			return
		case <-ticker.C:
		}
	}
}

func (s *Service) runDue(ctx context.Context) {
	claims, err := s.conns.ClaimDue(ctx, every, stale, claimLimit)
	if err != nil {
		if ctx.Err() == nil {
			s.log.ErrorContext(ctx, "claim due connections", "error", err)
		}
		return
	}
	for _, c := range claims {
		s.run(ctx, c)
	}
}

func (s *Service) Trigger(ctx context.Context, userID, connectionID uuid.UUID) error {
	claim, err := s.conns.Claim(ctx, userID, connectionID, stale)
	if err != nil {
		return err
	}
	if s.inline {
		s.run(ctx, claim)
		return nil
	}
	s.running.Go(func() { s.run(context.WithoutCancel(ctx), claim) })
	return nil
}

func (s *Service) OnConnected(c connections.Claim) {
	err := s.Trigger(context.Background(), c.UserID, c.ConnectionID)
	if err != nil && !errors.Is(err, connections.ErrSyncRunning) {
		s.log.Error("start first sync", "connection_id", c.ConnectionID, "error", err)
	}
}

func (s *Service) Wait() {
	s.running.Wait()
}

func (s *Service) run(ctx context.Context, c connections.Claim) {
	ctx, cancel := context.WithTimeout(ctx, runTimeout)
	defer cancel()
	started := s.now()
	log := s.log.With("connection_id", c.ConnectionID, "provider", c.Provider)

	pull, token, reason, err := s.pull(ctx, c)
	if err == nil {
		err = s.health.Write(ctx, c.UserID, c.ConnectionID, pull.Batch)
		if err != nil {
			reason = reasonStorage
		}
	}
	if err != nil {
		log.WarnContext(ctx, "sync failed", "reason", reason, "error", err)
		finishErr := s.conns.SyncFailed(context.WithoutCancel(ctx), c, reason, reason == reasonReauth)
		if finishErr != nil {
			log.ErrorContext(ctx, "record sync failure", "error", finishErr)
		}
		return
	}
	routes := s.fetchRoutes(ctx, c, token, log)
	err = s.conns.SyncSucceeded(ctx, c)
	if err != nil {
		log.ErrorContext(ctx, "record sync success", "error", err)
		return
	}
	log.InfoContext(ctx, "synced",
		"backfill", !c.Backfilled,
		"days", len(pull.Batch.Days), "nights", len(pull.Batch.Sleep), "workouts", len(pull.Batch.Workouts), "routes", routes,
		"partial", strings.Join(pull.Partial, ","), "ms", s.now().Sub(started).Milliseconds())
}

func (s *Service) fetchRoutes(ctx context.Context, c connections.Claim, token string, log *slog.Logger) int {
	fetcher, ok := s.pullers[c.Provider].(RouteFetcher)
	if !ok {
		return 0
	}
	pending, err := s.health.PendingRoutes(ctx, c.ConnectionID, routesPerRun)
	if err != nil {
		log.ErrorContext(ctx, "list pending routes", "error", err)
		return 0
	}
	saved := 0
	for _, p := range pending {
		route, err := fetcher.Route(ctx, token, p.ExternalID)
		switch {
		case errors.Is(err, connections.ErrScopeMissing):
			return saved
		case errors.Is(err, connections.ErrNoRoute):
			err = s.health.MarkRouteUnavailable(ctx, c.ConnectionID, p.ExternalID)
		case err == nil:
			err = s.health.SaveRoute(ctx, c.ConnectionID, p, route)
			if err == nil {
				saved++
			}
		}
		if err != nil {
			log.WarnContext(ctx, "fetch route", "error", err)
			return saved
		}
	}
	return saved
}

func (s *Service) pull(ctx context.Context, c connections.Claim) (health.Pull, string, string, error) {
	puller, ok := s.pullers[c.Provider]
	if !ok {
		return health.Pull{}, "", reasonUnavailable, connections.ErrUnknownProvider
	}
	token, err := s.conns.AccessToken(ctx, c)
	if errors.Is(err, connections.ErrReauthRequired) {
		return health.Pull{}, "", reasonReauth, err
	}
	if err != nil {
		return health.Pull{}, "", reasonUnavailable, err
	}
	loc, err := s.tz.Location(ctx, c.UserID)
	if err != nil {
		return health.Pull{}, "", reasonStorage, err
	}
	days := incrementalDays
	if !c.Backfilled {
		days = backfillDays
	}
	pull, err := puller.Pull(ctx, token, health.Window{Days: days, Location: loc, Now: s.now()})
	if errors.Is(err, connections.ErrGrantRevoked) {
		return health.Pull{}, "", reasonReauth, err
	}
	if err != nil {
		return health.Pull{}, "", reasonUnavailable, err
	}
	return pull, token, "", nil
}
