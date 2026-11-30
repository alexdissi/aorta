package auth

import (
	"aorta/internal/platform/httpx"
	"errors"
	"strings"

	"github.com/labstack/echo/v5"
)

const sessionCookie = "session"

type Authenticator struct {
	svc     *Service
	cookies httpx.CookieJar
}

func NewAuthenticator(svc *Service, cookies httpx.CookieJar) *Authenticator {
	return &Authenticator{svc: svc, cookies: cookies}
}

func (a *Authenticator) token(c *echo.Context) string {
	header := c.Request().Header.Get(echo.HeaderAuthorization)
	if token, ok := strings.CutPrefix(header, "Bearer "); ok {
		return strings.TrimSpace(token)
	}
	return a.cookies.Get(c, sessionCookie)
}

func (a *Authenticator) Optional() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			token := a.token(c)
			if token == "" {
				return next(c)
			}
			id, err := a.svc.Authenticate(c.Request().Context(), token)
			switch {
			case err == nil:
				httpx.SetIdentity(c, id)
			case !errors.Is(err, httpx.ErrUnauthenticated):
				return err
			}
			return next(c)
		}
	}
}

func (a *Authenticator) Required() echo.MiddlewareFunc {
	optional := a.Optional()
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return optional(func(c *echo.Context) error {
			_, err := httpx.CurrentIdentity(c)
			if err != nil {
				return err
			}
			return next(c)
		})
	}
}

func (a *Authenticator) ClearSession(c *echo.Context) {
	a.cookies.Clear(c, sessionCookie)
}
