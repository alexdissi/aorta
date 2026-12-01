package app

import (
	"aorta/internal/auth"
	"aorta/internal/connections"
	"aorta/internal/connections/googlehealth"
	"aorta/internal/connections/strava"
	"aorta/internal/health"
	"aorta/internal/insights"
	"aorta/internal/mcp"
	"aorta/internal/platform/database"
	"aorta/internal/platform/flow"
	"aorta/internal/platform/httpx"
	"aorta/internal/platform/mail"
	"aorta/internal/platform/secure"
	"aorta/internal/scores"
	"aorta/internal/stress"
	"aorta/internal/syncer"
	"aorta/internal/users"
	"context"
	"fmt"
	"log/slog"
	"time"
)

type App struct {
	Config        Config
	DB            *database.DB
	Log           *slog.Logger
	Cookies       httpx.CookieJar
	Auth          *auth.Service
	Authenticator *auth.Authenticator
	Connections   *connections.Service
	Users         *users.Service
	Health        *health.Service
	Sync          *syncer.Service
	Scores        *scores.Service
	Insights      *insights.Service
	MCP           *mcp.Service
	Stress        *stress.Service
}

type HealthProvider interface {
	connections.Provider
	syncer.Puller
}

type Overrides struct {
	Now             func() time.Time
	Mail            mail.Sender
	SignInProviders []auth.OAuthProvider
	HealthProviders []HealthProvider
	SyncInline      bool
}

func New(cfg Config, db *database.DB, log *slog.Logger, o *Overrides) (*App, error) {
	if o == nil {
		o = &Overrides{}
	}
	now := o.Now
	if now == nil {
		now = time.Now
	}
	flows := flow.NewStore(db, now)
	cookies := httpx.NewCookieJar(cfg.Production())

	mailer := o.Mail
	switch {
	case mailer != nil:
	case cfg.ResendAPIKey != "":
		mailer = mail.NewResend(cfg.ResendAPIKey, cfg.MailFrom())
	default:
		mailer = mail.NewLog(log.With("module", "mail"))
	}

	signIn, sources := o.SignInProviders, o.HealthProviders
	if cfg.GoogleEnabled() {
		signIn = append(signIn, auth.NewGoogle(cfg.GoogleClientID, cfg.GoogleSecret, cfg.AppURL+"/api/auth/oauth/google/callback"))
		sources = append(sources, googlehealth.New(googlehealth.Config{
			ClientID:     cfg.GoogleClientID,
			ClientSecret: cfg.GoogleSecret,
			RedirectURL:  cfg.AppURL + "/api/connections/google_health/callback",
		}))
	}
	if cfg.StravaEnabled() {
		sources = append(sources, strava.New(strava.Config{
			ClientID:     cfg.StravaClientID,
			ClientSecret: cfg.StravaSecret,
			RedirectURL:  cfg.AppURL + "/api/connections/strava/callback",
		}))
	}

	authSvc, err := auth.NewService(auth.Deps{
		Store:     auth.NewStore(db, now),
		Flows:     flows,
		Tx:        db,
		Mail:      mailer,
		Providers: signIn,
		Config: auth.Config{
			AppURL:        cfg.AppURL,
			RPID:          cfg.host(),
			RPDisplayName: "Aorta",
			RPOrigins:     []string{cfg.origin()},
		},
		Log: log,
	})
	if err != nil {
		return nil, err
	}

	sealer, err := secure.NewSealer(cfg.Secret, "health-connection-tokens")
	if err != nil {
		return nil, fmt.Errorf("create token sealer: %w", err)
	}
	providers := make([]connections.Provider, len(sources))
	pullers := make(map[string]syncer.Puller, len(sources))
	for i, p := range sources {
		providers[i] = p
		pullers[p.ID()] = p
	}
	connectionsSvc := connections.NewService(connections.Deps{
		Store:     connections.NewStore(db, now),
		Flows:     flows,
		Tx:        db,
		Sealer:    sealer,
		Providers: providers,
		Log:       log,
		Now:       now,
	})
	healthSvc := health.NewService(health.Deps{Store: health.NewStore(db), Tx: db, Now: now})

	usersSvc := users.NewService(users.Deps{
		Store:       users.NewStore(db, now),
		Tx:          db,
		Auth:        authSvc,
		Connections: connectionsSvc,
	})

	syncSvc := syncer.NewService(syncer.Deps{
		Connections: connectionsSvc,
		Health:      healthSvc,
		Timezones:   usersSvc,
		Pullers:     pullers,
		Log:         log,
		Now:         now,
		Inline:      o.SyncInline,
	})
	connectionsSvc.OnConnected(syncSvc.OnConnected)
	scoresSvc := scores.NewService(scores.Deps{Health: healthSvc, Goals: usersSvc})
	insightsSvc := insights.NewService(insights.Deps{Health: healthSvc, Scores: scoresSvc, Profile: usersSvc, Now: now})
	mcpSvc := mcp.NewService(mcp.Deps{
		Store:  mcp.NewStore(db, now),
		Tx:     db,
		Data:   &mcp.Data{Health: healthSvc, Scores: scoresSvc, Insights: insightsSvc, Users: usersSvc, Now: now},
		Origin: cfg.origin(),
		Log:    log,
		Now:    now,
	})

	return &App{
		Config:        cfg,
		DB:            db,
		Log:           log,
		Cookies:       cookies,
		Auth:          authSvc,
		Authenticator: auth.NewAuthenticator(authSvc, cookies),
		Connections:   connectionsSvc,
		Users:         usersSvc,
		Health:        healthSvc,
		Sync:          syncSvc,
		Scores:        scoresSvc,
		Insights:      insightsSvc,
		MCP:           mcpSvc,
		Stress:        stress.NewService(stress.Deps{Health: healthSvc, Profile: usersSvc, Now: now}),
	}, nil
}

func (a *App) RunCleanup(ctx context.Context, every time.Duration) {
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for {
		err := a.Auth.Cleanup(ctx)
		if err != nil && ctx.Err() == nil {
			a.Log.ErrorContext(ctx, "cleanup expired auth state", "error", err)
		}
		err = a.MCP.Purge(ctx)
		if err != nil && ctx.Err() == nil {
			a.Log.ErrorContext(ctx, "cleanup expired mcp state", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
