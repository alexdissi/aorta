package server

import (
	"aorta/internal/platform/httpx"
	"cmp"
	"errors"
	"log/slog"
	"mime"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"uuid"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"
)

const requestIDHeader = "X-Request-Id"

var validRequestID = regexp.MustCompile(`^[A-Za-z0-9._-]{8,64}$`)

func requestID() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			id := c.Request().Header.Get(requestIDHeader)
			if !validRequestID.MatchString(id) {
				id = uuid.NewV7().String()
			}
			c.Response().Header().Set(requestIDHeader, id)
			return next(c)
		}
	}
}

func accessLog(log *slog.Logger) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			start := time.Now()
			err := next(c)
			if err != nil {
				c.Echo().HTTPErrorHandler(c, err)
			}
			res, _ := echo.UnwrapResponse(c.Response())
			status := http.StatusOK
			if res != nil {
				status = res.Status
			}
			attrs := []any{
				"method", c.Request().Method,
				"path", c.Path(),
				"status", status,
				"duration_ms", time.Since(start).Milliseconds(),
				"request_id", c.Response().Header().Get(requestIDHeader),
			}
			if err != nil && httpx.IsServerError(err) {
				log.ErrorContext(c.Request().Context(), "request failed", append(attrs, "error", err)...)
			} else {
				log.InfoContext(c.Request().Context(), "request", attrs...)
			}
			return nil
		}
	}
}

func errorHandler() echo.HTTPErrorHandler {
	return func(c *echo.Context, err error) {
		res, _ := echo.UnwrapResponse(c.Response())
		if res != nil && res.Committed {
			return
		}
		_ = httpx.WriteError(c, err)
	}
}

func sameOrigin(appURL string) echo.MiddlewareFunc {
	allowed := originOf(appURL)
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			req := c.Request()
			if req.Method == http.MethodGet || req.Method == http.MethodHead || req.Method == http.MethodOptions {
				return next(c)
			}
			if strings.HasPrefix(req.Header.Get(echo.HeaderAuthorization), "Bearer ") {
				return next(c)
			}
			if originOf(cmp.Or(req.Header.Get(echo.HeaderOrigin), req.Referer())) != allowed {
				return httpx.Forbidden("cross_site", "Cross-site request refused")
			}
			if req.ContentLength == 0 {
				return next(c)
			}
			mediaType, _, _ := mime.ParseMediaType(req.Header.Get(echo.HeaderContentType))
			if mediaType != echo.MIMEApplicationJSON {
				return &httpx.AppError{Status: http.StatusUnsupportedMediaType, Code: "unsupported_media_type", Msg: "Content-Type must be application/json"}
			}
			return next(c)
		}
	}
}

func originOf(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme == "" || u.Host == "" {
		return ""
	}
	return strings.ToLower(u.Scheme + "://" + u.Host)
}

var errTooManyRequests = httpx.TooMany("rate_limited", "Too many requests, slow down")

func limiter(perSecond float64, burst int) echo.MiddlewareFunc {
	return middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
		Store: middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{
			Rate: perSecond, Burst: burst, ExpiresIn: 10 * time.Minute,
		}),
		IdentifierExtractor: func(c *echo.Context) (string, error) { return c.RealIP(), nil },
		ErrorHandler:        func(*echo.Context, error) error { return errors.New("rate limiter: no client identifier") },
		DenyHandler:         func(*echo.Context, string, error) error { return errTooManyRequests },
	})
}

func securityHeaders() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			h := c.Response().Header()
			h.Set("X-Content-Type-Options", "nosniff")
			h.Set("Referrer-Policy", "no-referrer")
			h.Set("X-Frame-Options", "DENY")
			h.Set("Cache-Control", "no-store")
			return next(c)
		}
	}
}

func keyedLimiter(perSecond float64, burst int, key func(*echo.Context) (string, error)) echo.MiddlewareFunc {
	return middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
		Store: middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{
			Rate: perSecond, Burst: burst, ExpiresIn: 10 * time.Minute,
		}),
		IdentifierExtractor: key,
		ErrorHandler:        func(*echo.Context, error) error { return errTooManyRequests },
		DenyHandler:         func(*echo.Context, string, error) error { return errTooManyRequests },
	})
}
