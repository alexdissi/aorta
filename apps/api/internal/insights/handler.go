package insights

import (
	"aorta/internal/platform/httpx"
	"net/http"
	"strconv"

	"github.com/labstack/echo/v5"
)

var ErrInvalidDays = httpx.Invalid("invalid_days", "days must be 7, 14, 30 or 90")

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) Bind(g *echo.Group) {
	g.GET("/sleep", h.sleep)
	g.GET("/recovery", h.recovery)
	g.GET("/activity", h.activity)
}

func daysOf(c *echo.Context) (int, error) {
	days, err := strconv.Atoi(c.QueryParam("days"))
	if err != nil {
		return 0, ErrInvalidDays
	}
	switch days {
	case 7, 14, 30, 90:
		return days, nil
	}
	return 0, ErrInvalidDays
}

func serve[T any](c *echo.Context, load func(id httpx.Identity, days int) (T, error)) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	days, err := daysOf(c)
	if err != nil {
		return err
	}
	out, err := load(id, days)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) sleep(c *echo.Context) error {
	return serve(c, func(id httpx.Identity, days int) (SleepOutput, error) {
		return h.svc.Sleep(c.Request().Context(), id.UserID, days)
	})
}

func (h *Handler) recovery(c *echo.Context) error {
	return serve(c, func(id httpx.Identity, days int) (RecoveryOutput, error) {
		return h.svc.Recovery(c.Request().Context(), id.UserID, days)
	})
}

func (h *Handler) activity(c *echo.Context) error {
	return serve(c, func(id httpx.Identity, days int) (ActivityOutput, error) {
		return h.svc.Activity(c.Request().Context(), id.UserID, days)
	})
}
