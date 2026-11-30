package main

import (
	"aorta/internal/app"
	"aorta/internal/platform/database"
	"aorta/internal/server"
	"aorta/migrations"
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
	_ "time/tzdata"
)

const (
	shutdownTimeout = 20 * time.Second
	cleanupInterval = 10 * time.Minute
)

func main() {
	os.Exit(run())
}

func run() int {
	cfg, err := app.LoadConfig(os.Getenv)
	log := newLogger(cfg.Production())
	if err != nil {
		log.Error("load config", "error", err)
		return 1
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	db, err := database.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Error("open database", "error", err)
		return 1
	}
	defer db.Close()

	err = db.Migrate(ctx, migrations.FS, log)
	if err != nil {
		log.Error("migrate", "error", err)
		return 1
	}

	a, err := app.New(cfg, db, log, nil)
	if err != nil {
		log.Error("build app", "error", err)
		return 1
	}
	go a.RunCleanup(ctx, cleanupInterval)
	go a.Sync.Run(ctx)

	srv := server.New(a)
	errc := make(chan error, 1)
	go func() {
		log.Info("aorta api listening", "addr", srv.Addr, "app_url", cfg.AppURL)
		errc <- srv.ListenAndServe()
	}()

	select {
	case err = <-errc:
		if !errors.Is(err, http.ErrServerClosed) {
			log.Error("serve", "error", err)
			return 1
		}
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	err = srv.Shutdown(shutdownCtx)
	if err != nil {
		log.Error("shutdown", "error", err)
		return 1
	}
	return 0
}

func newLogger(production bool) *slog.Logger {
	if production {
		return slog.New(slog.NewJSONHandler(os.Stdout, nil))
	}
	return slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelDebug}))
}
