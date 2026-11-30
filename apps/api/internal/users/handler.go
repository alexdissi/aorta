package users

import (
	"aorta/internal/platform/httpx"
	"net/http"

	"github.com/labstack/echo/v5"
)

type Handler struct {
	svc          *Service
	clearSession func(c *echo.Context)
}

func NewHandler(svc *Service, clearSession func(c *echo.Context)) *Handler {
	return &Handler{svc: svc, clearSession: clearSession}
}

func (h *Handler) Bind(g *echo.Group) {
	g.GET("", h.me)
	g.PATCH("", h.update)
	g.DELETE("", h.delete)
}

func (h *Handler) me(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	out, err := h.svc.Me(c.Request().Context(), id.UserID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) update(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	in, err := httpx.Bind[UpdateInput](c)
	if err != nil {
		return err
	}
	out, err := h.svc.Update(c.Request().Context(), id.UserID, in)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) delete(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	err = h.svc.Delete(c.Request().Context(), id)
	if err != nil {
		return err
	}
	h.clearSession(c)
	return c.NoContent(http.StatusNoContent)
}
