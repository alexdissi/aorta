package httpx

import (
	"time"
	"uuid"

	"github.com/labstack/echo/v5"
)

type Identity struct {
	UserID       uuid.UUID
	SessionID    uuid.UUID
	SignedInAt   time.Time
	SessionToken string
}

const identityKey = "aorta.identity"

var ErrUnauthenticated = Unauthorized("unauthenticated", "Sign in to continue")

func SetIdentity(c *echo.Context, id Identity) { c.Set(identityKey, id) }

func CurrentIdentity(c *echo.Context) (Identity, error) {
	id, ok := c.Get(identityKey).(Identity)
	if !ok || id.UserID == uuid.Nil() {
		return Identity{}, ErrUnauthenticated
	}
	return id, nil
}

type Client struct {
	IP        string
	UserAgent string
}

func ClientOf(c *echo.Context) Client {
	ua := c.Request().UserAgent()
	if len(ua) > 255 {
		ua = ua[:255]
	}
	return Client{IP: c.RealIP(), UserAgent: ua}
}
