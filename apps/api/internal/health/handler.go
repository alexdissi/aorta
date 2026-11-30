package health

import (
	"aorta/internal/platform/httpx"
	"net/http"
	"time"
	"uuid"

	"github.com/labstack/echo/v5"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) Bind(g *echo.Group) {
	g.GET("/days", h.days)
	g.GET("/sleep", h.sleep)
	g.GET("/workouts", h.workouts)
	g.GET("/workouts/:id", h.workout)
	g.GET("/heart-rate", h.heartRate)
}

func rangeOf(c *echo.Context) (Range, error) {
	return ParseRange(c.QueryParam("from"), c.QueryParam("to"))
}

func list[T, O any](c *echo.Context, load func(r Range) ([]T, error), convert func(T) O) error {
	r, err := rangeOf(c)
	if err != nil {
		return err
	}
	items, err := load(r)
	if err != nil {
		return err
	}
	out := make([]O, len(items))
	for i, item := range items {
		out[i] = convert(item)
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) days(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	return list(c, func(r Range) ([]Day, error) { return h.svc.Days(c.Request().Context(), id.UserID, r) }, toDay)
}

func (h *Handler) sleep(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	return list(c, func(r Range) ([]SleepSession, error) { return h.svc.Sleep(c.Request().Context(), id.UserID, r) }, toSleep)
}

func (h *Handler) workouts(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	return list(c, func(r Range) ([]Workout, error) { return h.svc.Workouts(c.Request().Context(), id.UserID, r) }, toWorkout)
}

func (h *Handler) workout(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	workoutID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		return ErrWorkoutNotFound
	}
	w, route, err := h.svc.Workout(c.Request().Context(), id.UserID, workoutID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, toWorkoutDetail(w, route))
}

func (h *Handler) heartRate(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	day, err := time.Parse(time.DateOnly, c.QueryParam("date"))
	if err != nil {
		return ErrInvalidRange
	}
	hr, _, err := h.svc.HeartRate(c.Request().Context(), id.UserID, day)
	if err != nil {
		return err
	}
	if hr.BPM == nil {
		hr.BPM = []int16{}
	}
	return c.JSON(http.StatusOK, HeartRateOutput{Date: day.Format(time.DateOnly), BPM: hr.BPM})
}
