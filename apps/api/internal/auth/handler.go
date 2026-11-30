package auth

import (
	"aorta/internal/platform/httpx"
	"errors"
	"io"
	"net/http"
	"net/url"
	"uuid"

	"github.com/labstack/echo/v5"
)

const (
	oauthStateCookie   = "oauth_state"
	maxCeremonyPayload = 64 << 10
)

type Handler struct {
	svc     *Service
	auth    *Authenticator
	cookies httpx.CookieJar
	appURL  string
}

func NewHandler(svc *Service, auth *Authenticator, cookies httpx.CookieJar, appURL string) *Handler {
	return &Handler{svc: svc, auth: auth, cookies: cookies, appURL: appURL}
}

type Limits struct {
	Strict echo.MiddlewareFunc
	Crypto echo.MiddlewareFunc
}

func (h *Handler) Bind(g *echo.Group, limits Limits) {
	session := h.auth.Required()

	pwd := g.Group("/password")
	pwd.POST("/register", h.passwordRegister, limits.Strict)
	pwd.POST("/register/verify", h.passwordRegisterVerify, limits.Crypto)
	pwd.POST("/login", h.passwordLogin, limits.Crypto)
	pwd.POST("/forgot", h.passwordForgot, limits.Strict)
	pwd.POST("/reset", h.passwordReset, limits.Crypto)
	pwd.PUT("", h.passwordChange, session, limits.Crypto)

	pk := g.Group("/passkey")
	pk.POST("/register", h.passkeyRegister, limits.Strict)
	pk.POST("/register/verify", h.passkeyRegisterVerify, limits.Crypto)
	pk.POST("/register/finish", h.passkeyRegisterFinish, limits.Crypto)
	pk.POST("/login", h.passkeyLogin, limits.Crypto)
	pk.POST("/login/finish", h.passkeyLoginFinish, limits.Crypto)

	keys := g.Group("/passkeys", session)
	keys.GET("", h.passkeyList)
	keys.POST("", h.passkeyAdd)
	keys.POST("/finish", h.passkeyAddFinish, limits.Crypto)
	keys.PATCH("/:id", h.passkeyRename)
	keys.DELETE("/:id", h.passkeyDelete)

	oauth := g.Group("/oauth/:provider")
	oauth.GET("/start", h.oauthStart, h.auth.Optional(), limits.Crypto)
	oauth.GET("/callback", h.oauthCallback, h.auth.Optional(), limits.Crypto)
	oauth.DELETE("", h.oauthUnlink, session)

	g.GET("/methods", h.methods, session)
	g.GET("/providers", h.providers)
	g.GET("/sessions", h.sessions, session)
	g.DELETE("/sessions", h.revokeOtherSessions, session)
	g.DELETE("/sessions/:id", h.revokeSession, session)
	g.POST("/logout", h.logout)
}

func (h *Handler) writeSession(c *echo.Context, s IssuedSession) error {
	if s.Client == ClientNative {
		return c.JSON(http.StatusOK, SessionOutput{Token: s.Token, ExpiresAt: s.ExpiresAt})
	}
	h.cookies.Set(c, sessionCookie, s.Token, SessionTTL)
	return c.JSON(http.StatusOK, SessionOutput{ExpiresAt: s.ExpiresAt})
}

func pathUUID(c *echo.Context, name string, notFound error) (uuid.UUID, error) {
	id, err := uuid.Parse(c.Param(name))
	if err != nil {
		return uuid.Nil(), notFound
	}
	return id, nil
}

func ceremony(c *echo.Context) (CeremonyFinish, error) {
	body, err := io.ReadAll(io.LimitReader(c.Request().Body, maxCeremonyPayload+1))
	if err != nil || len(body) > maxCeremonyPayload {
		return CeremonyFinish{}, ErrPasskeyFailed
	}
	flowID := c.QueryParam("flow_id")
	if flowID == "" {
		return CeremonyFinish{}, ErrPasskeyFailed
	}
	return CeremonyFinish{FlowID: flowID, Body: body, Client: parseClient(c.QueryParam("client")), Name: c.QueryParam("name")}, nil
}

func (h *Handler) passwordRegister(c *echo.Context) error {
	in, err := httpx.Bind[PasswordRegisterInput](c)
	if err != nil {
		return err
	}
	out, err := h.svc.PasswordRegister(c.Request().Context(), in)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusAccepted, out)
}

func (h *Handler) passwordRegisterVerify(c *echo.Context) error {
	in, err := httpx.Bind[PasswordRegisterVerifyInput](c)
	if err != nil {
		return err
	}
	s, err := h.svc.PasswordRegisterVerify(c.Request().Context(), in, httpx.ClientOf(c))
	if err != nil {
		return err
	}
	return h.writeSession(c, s)
}

func (h *Handler) passwordLogin(c *echo.Context) error {
	in, err := httpx.Bind[PasswordLoginInput](c)
	if err != nil {
		return err
	}
	s, err := h.svc.PasswordLogin(c.Request().Context(), in, httpx.ClientOf(c))
	if err != nil {
		return err
	}
	return h.writeSession(c, s)
}

func (h *Handler) passwordForgot(c *echo.Context) error {
	in, err := httpx.Bind[PasswordForgotInput](c)
	if err != nil {
		return err
	}
	err = h.svc.PasswordForgot(c.Request().Context(), in)
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusAccepted)
}

func (h *Handler) passwordReset(c *echo.Context) error {
	in, err := httpx.Bind[PasswordResetInput](c)
	if err != nil {
		return err
	}
	s, err := h.svc.PasswordReset(c.Request().Context(), in, httpx.ClientOf(c))
	if err != nil {
		return err
	}
	return h.writeSession(c, s)
}

func (h *Handler) passwordChange(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	in, err := httpx.Bind[PasswordChangeInput](c)
	if err != nil {
		return err
	}
	err = h.svc.PasswordChange(c.Request().Context(), id, in)
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

func (h *Handler) passkeyRegister(c *echo.Context) error {
	in, err := httpx.Bind[PasskeyRegisterInput](c)
	if err != nil {
		return err
	}
	err = h.svc.PasskeyRegister(c.Request().Context(), in)
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusAccepted)
}

func (h *Handler) passkeyRegisterVerify(c *echo.Context) error {
	in, err := httpx.Bind[PasskeyRegisterVerifyInput](c)
	if err != nil {
		return err
	}
	out, err := h.svc.PasskeyRegisterVerify(c.Request().Context(), in)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) passkeyRegisterFinish(c *echo.Context) error {
	in, err := ceremony(c)
	if err != nil {
		return err
	}
	s, err := h.svc.PasskeyRegisterFinish(c.Request().Context(), in, httpx.ClientOf(c))
	if err != nil {
		return err
	}
	return h.writeSession(c, s)
}

func (h *Handler) passkeyLogin(c *echo.Context) error {
	out, err := h.svc.PasskeyLogin(c.Request().Context())
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) passkeyLoginFinish(c *echo.Context) error {
	in, err := ceremony(c)
	if err != nil {
		return err
	}
	s, err := h.svc.PasskeyLoginFinish(c.Request().Context(), in, httpx.ClientOf(c))
	if err != nil {
		return err
	}
	return h.writeSession(c, s)
}

func (h *Handler) passkeyList(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	out, err := h.svc.ListPasskeys(c.Request().Context(), id.UserID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) passkeyAdd(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	out, err := h.svc.AddPasskey(c.Request().Context(), id)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) passkeyAddFinish(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	in, err := ceremony(c)
	if err != nil {
		return err
	}
	out, err := h.svc.AddPasskeyFinish(c.Request().Context(), id, in)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, out)
}

func (h *Handler) passkeyRename(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	passkeyID, err := pathUUID(c, "id", ErrPasskeyNotFound)
	if err != nil {
		return err
	}
	in, err := httpx.Bind[PasskeyRenameInput](c)
	if err != nil {
		return err
	}
	out, err := h.svc.RenamePasskey(c.Request().Context(), id.UserID, passkeyID, in)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) passkeyDelete(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	passkeyID, err := pathUUID(c, "id", ErrPasskeyNotFound)
	if err != nil {
		return err
	}
	err = h.svc.DeletePasskey(c.Request().Context(), id, passkeyID)
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

func (h *Handler) oauthStart(c *echo.Context) error {
	var current *httpx.Identity
	if id, err := httpx.CurrentIdentity(c); err == nil {
		current = &id
	}
	intent := IntentLogin
	if c.QueryParam("intent") == string(IntentLink) {
		intent = IntentLink
	}
	start, err := h.svc.StartOAuth(c.Request().Context(), c.Param("provider"), intent, current)
	if err != nil {
		return err
	}
	h.cookies.Set(c, oauthStateCookie, start.State, flowTTL)
	return c.Redirect(http.StatusFound, start.URL)
}

func (h *Handler) oauthCallback(c *echo.Context) error {
	var current *httpx.Identity
	if id, err := httpx.CurrentIdentity(c); err == nil {
		current = &id
	}
	cookieState := h.cookies.Get(c, oauthStateCookie)
	h.cookies.Clear(c, oauthStateCookie)
	result, err := h.svc.FinishOAuth(c.Request().Context(), OAuthCallback{
		Provider:    c.Param("provider"),
		State:       c.QueryParam("state"),
		Code:        c.QueryParam("code"),
		Error:       c.QueryParam("error"),
		CookieState: cookieState,
		Current:     current,
		From:        httpx.ClientOf(c),
	})
	target := h.appURL + "/app/"
	if result.Intent == IntentLink {
		target = h.appURL + "/app/settings"
	}
	if oauthErr, ok := errors.AsType[OAuthError](err); ok {
		return c.Redirect(http.StatusFound, target+"?auth_error="+url.QueryEscape(string(oauthErr)))
	}
	if err != nil {
		return err
	}
	if result.Session != nil {
		h.cookies.Set(c, sessionCookie, result.Session.Token, SessionTTL)
	}
	if result.Intent == IntentLink {
		target += "?linked=" + url.QueryEscape(c.Param("provider"))
	}
	return c.Redirect(http.StatusFound, target)
}

func (h *Handler) oauthUnlink(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	err = h.svc.UnlinkProvider(c.Request().Context(), id, c.Param("provider"))
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

func (h *Handler) methods(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	out, err := h.svc.Methods(c.Request().Context(), id.UserID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) providers(c *echo.Context) error {
	return c.JSON(http.StatusOK, map[string][]string{"providers": h.svc.Providers()})
}

func (h *Handler) sessions(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	out, err := h.svc.ListSessions(c.Request().Context(), id)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) revokeOtherSessions(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	err = h.svc.RevokeOtherSessions(c.Request().Context(), id)
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

func (h *Handler) revokeSession(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	sessionID, err := pathUUID(c, "id", ErrSessionNotFound)
	if err != nil {
		return err
	}
	err = h.svc.RevokeSession(c.Request().Context(), id, sessionID)
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

func (h *Handler) logout(c *echo.Context) error {
	err := h.svc.Logout(c.Request().Context(), h.auth.token(c))
	if err != nil {
		return err
	}
	h.cookies.Clear(c, sessionCookie)
	return c.NoContent(http.StatusNoContent)
}
