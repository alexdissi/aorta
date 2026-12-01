package server

import (
	"aorta/internal/app"
	"aorta/internal/auth"
	"aorta/internal/connections"
	"aorta/internal/health"
	"aorta/internal/insights"
	"aorta/internal/mcp"
	"aorta/internal/scores"
	"aorta/internal/stress"
	"aorta/internal/syncer"
	"aorta/internal/users"
	"context"
	"net/http"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"
)

func New(a *app.App) *http.Server {
	return &http.Server{
		Addr:              ":8080",
		Handler:           Routes(a),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       time.Minute,
	}
}

func Routes(a *app.App) *echo.Echo {
	e := echo.New()
	e.Logger = a.Log
	e.HTTPErrorHandler = errorHandler()
	e.IPExtractor = echo.ExtractIPFromXFFHeader()
	e.Use(requestID(), accessLog(a.Log), middleware.Recover(), securityHeaders(), middleware.BodyLimit(1<<20))

	e.GET("/healthz", func(c *echo.Context) error {
		ctx, cancel := context.WithTimeout(c.Request().Context(), time.Second)
		defer cancel()
		if err := a.DB.Ping(ctx); err != nil {
			return c.JSON(http.StatusServiceUnavailable, map[string]string{"status": "database unavailable"})
		}
		return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
	})

	mcpHandler := mcp.NewHandler(a.MCP, a.Log)
	public := e.Group("/api")
	mcpHandler.BindDiscovery(e, public)
	mcpHandler.BindPublic(public, limiter(1.0/5, 10), keyedLimiter(5, 30, mcp.GrantKey))

	api := e.Group("/api", sameOrigin(a.Config.AppURL))
	session := a.Authenticator.Required()

	auth.NewHandler(a.Auth, a.Authenticator, a.Cookies, a.Config.AppURL).Bind(api.Group("/auth"), auth.Limits{
		Strict: limiter(1.0/20, 5),
		Crypto: limiter(1.0/2, 10),
	})
	users.NewHandler(a.Users, a.Authenticator.ClearSession).Bind(api.Group("/me", session))
	sources := api.Group("/connections", session)
	connections.NewHandler(a.Connections, a.Cookies, a.Config.AppURL).Bind(sources)
	syncer.NewHandler(a.Sync).Bind(sources, limiter(1.0/10, 3))
	health.NewHandler(a.Health).Bind(api.Group("/health", session))
	scores.NewHandler(a.Scores).Bind(api.Group("/scores", session))
	insights.NewHandler(a.Insights).Bind(api.Group("/insights", session))
	stress.NewHandler(a.Stress).Bind(api.Group("/stress", session))
	mcpHandler.BindConsent(api.Group("", session))
	mcpHandler.BindConnections(api.Group("/ai", session))
	return e
}
