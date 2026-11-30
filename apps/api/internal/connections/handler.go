package connections

import (
	"aorta/internal/platform/httpx"
	"errors"
	"net/http"
	"net/url"
	"uuid"

	"github.com/labstack/echo/v5"
)

const stateCookie = "connect_state"

type Handler struct {
	svc     *Service
	cookies httpx.CookieJar
	appURL  string
}

func NewHandler(svc *Service, cookies httpx.CookieJar, appURL string) *Handler {
	return &Handler{svc: svc, cookies: cookies, appURL: appURL}
}

func (h *Handler) Bind(g *echo.Group) {
	g.GET("/providers", h.providers)
	g.GET("", h.list)
	g.GET("/:provider/start", h.start)
	g.GET("/:provider/callback", h.callback)
	g.DELETE("/:id", h.disconnect)
}

func (h *Handler) providers(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	out, err := h.svc.Providers(c.Request().Context(), id.UserID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) list(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	out, err := h.svc.List(c.Request().Context(), id.UserID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) start(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	start, err := h.svc.Start(c.Request().Context(), id.UserID, c.Param("provider"))
	if err != nil {
		return err
	}
	h.cookies.Set(c, stateCookie, start.State, connectFlowTTL)
	return c.Redirect(http.StatusFound, start.URL)
}

func (h *Handler) callback(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	cookieState := h.cookies.Get(c, stateCookie)
	h.cookies.Clear(c, stateCookie)
	target := h.appURL + "/app/settings"
	out, err := h.svc.Finish(c.Request().Context(), Callback{
		UserID:      id.UserID,
		Provider:    c.Param("provider"),
		State:       c.QueryParam("state"),
		CookieState: cookieState,
		Code:        c.QueryParam("code"),
		Error:       c.QueryParam("error"),
	})
	if connectErr, ok := errors.AsType[ConnectError](err); ok {
		return c.Redirect(http.StatusFound, target+"?connect_error="+url.QueryEscape(string(connectErr)))
	}
	if err != nil {
		return err
	}
	return c.Redirect(http.StatusFound, target+"?connected="+url.QueryEscape(out.Provider))
}

func (h *Handler) disconnect(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	connectionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		return ErrConnectionNotFound
	}
	err = h.svc.Disconnect(c.Request().Context(), id.UserID, connectionID)
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}
