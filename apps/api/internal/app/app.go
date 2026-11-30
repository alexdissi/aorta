package app

import (
	"aorta/internal/auth"
	"aorta/internal/connections"
	"aorta/internal/platform/database"
	"aorta/internal/platform/flow"
	"aorta/internal/platform/httpx"
	"aorta/internal/platform/mail"
	"aorta/internal/platform/secure"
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
}

type Overrides struct {
	Now             func() time.Time
	Mail            mail.Sender
	SignInProviders []auth.OAuthProvider
	HealthProviders []connections.Provider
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

	signIn, health := o.SignInProviders, o.HealthProviders
	if cfg.GoogleEnabled() {
		signIn = append(signIn, auth.NewGoogle(cfg.GoogleClientID, cfg.GoogleSecret, cfg.AppURL+"/api/auth/oauth/google/callback"))
		health = append(health, connections.NewGoogleHealth(cfg.GoogleClientID, cfg.GoogleSecret, cfg.AppURL+"/api/connections/google_health/callback"))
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
	connectionsSvc := connections.NewService(connections.Deps{
		Store:     connections.NewStore(db, now),
		Flows:     flows,
		Tx:        db,
		Sealer:    sealer,
		Providers: health,
		Log:       log,
	})

	usersSvc := users.NewService(users.Deps{
		Store:       users.NewStore(db, now),
		Tx:          db,
		Auth:        authSvc,
		Connections: connectionsSvc,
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
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
