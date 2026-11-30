package httpx

import (
	"net/http"
	"time"

	"github.com/labstack/echo/v5"
)

type CookieJar struct {
	secure bool
}

func NewCookieJar(secure bool) CookieJar { return CookieJar{secure: secure} }

func (j CookieJar) name(base string) string {
	if j.secure {
		return "__Host-" + base
	}
	return base
}

func (j CookieJar) Set(c *echo.Context, name, value string, maxAge time.Duration) {
	c.SetCookie(&http.Cookie{
		Name:     j.name(name),
		Value:    value,
		Path:     "/",
		MaxAge:   int(maxAge.Seconds()),
		HttpOnly: true,
		Secure:   j.secure,
		SameSite: http.SameSiteLaxMode,
	})
}

func (j CookieJar) Clear(c *echo.Context, name string) {
	c.SetCookie(&http.Cookie{
		Name:     j.name(name),
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   j.secure,
		SameSite: http.SameSiteLaxMode,
	})
}

func (j CookieJar) Get(c *echo.Context, name string) string {
	ck, err := c.Cookie(j.name(name))
	if err != nil {
		return ""
	}
	return ck.Value
}
