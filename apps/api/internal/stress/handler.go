package stress

import (
	"aorta/internal/platform/httpx"
	"net/http"
	"time"

	"github.com/labstack/echo/v5"
)

var (
	ErrInvalidDate = httpx.Invalid("invalid_date", "Use date as YYYY-MM-DD")
	ErrInvalidDays = httpx.Invalid("invalid_days", "Use days 7, 14 or 30")
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) Bind(g *echo.Group) {
	g.GET("", h.day)
	g.GET("/trend", h.trend)
}

func (h *Handler) day(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	ctx := c.Request().Context()
	day, err := h.svc.Today(ctx, id.UserID)
	if err != nil {
		return err
	}
	if raw := c.QueryParam("date"); raw != "" {
		day, err = time.Parse(time.DateOnly, raw)
		if err != nil {
			return ErrInvalidDate
		}
	}
	days, err := h.svc.Range(ctx, id.UserID, day, day)
	if err != nil {
		return err
	}
	if len(days) == 0 {
		return c.JSON(http.StatusOK, DayOutput{Date: day.Format(time.DateOnly), Bins: []BinOutput{}})
	}
	return c.JSON(http.StatusOK, toDay(days[0]))
}

func (h *Handler) trend(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	days := 14
	switch c.QueryParam("days") {
	case "", "14":
	case "7":
		days = 7
	case "30":
		days = 30
	default:
		return ErrInvalidDays
	}
	ctx := c.Request().Context()
	today, err := h.svc.Today(ctx, id.UserID)
	if err != nil {
		return err
	}
	list, err := h.svc.Range(ctx, id.UserID, today.AddDate(0, 0, -(days-1)), today)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, toTrend(list))
}
