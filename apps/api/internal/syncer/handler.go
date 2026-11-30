package syncer

import (
	"aorta/internal/connections"
	"aorta/internal/platform/httpx"
	"net/http"
	"uuid"

	"github.com/labstack/echo/v5"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) Bind(g *echo.Group, limit echo.MiddlewareFunc) {
	g.POST("/:id/sync", h.sync, limit)
}

func (h *Handler) sync(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	connectionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		return connections.ErrConnectionNotFound
	}
	err = h.svc.Trigger(c.Request().Context(), id.UserID, connectionID)
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusAccepted)
}
