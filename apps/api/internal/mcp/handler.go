package mcp

import (
	"aorta/internal/platform/httpx"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"uuid"

	"github.com/labstack/echo/v5"
)

const (
	maxRPCBody  = 1 << 20
	maxRPCBatch = 20
	identityKey = "mcp_identity"
)

type Handler struct {
	svc *Service
	log *slog.Logger
}

func NewHandler(svc *Service, log *slog.Logger) *Handler {
	return &Handler{svc: svc, log: log.With("module", "mcp.http")}
}

func (h *Handler) BindDiscovery(root *echo.Echo, api *echo.Group) {
	for _, path := range []string{"/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/api/mcp"} {
		root.GET(path, h.resourceMetadata)
	}
	for _, path := range []string{
		"/.well-known/oauth-authorization-server", "/.well-known/oauth-authorization-server/api",
		"/.well-known/openid-configuration", "/.well-known/openid-configuration/api",
	} {
		root.GET(path, h.serverMetadata)
	}
	api.GET("/.well-known/oauth-protected-resource", h.resourceMetadata)
	api.GET("/.well-known/oauth-protected-resource/mcp", h.resourceMetadata)
	api.GET("/.well-known/oauth-authorization-server", h.serverMetadata)
	api.GET("/.well-known/openid-configuration", h.serverMetadata)
}

func (h *Handler) BindPublic(api *echo.Group, strict, perGrant echo.MiddlewareFunc) {
	api.POST("/oauth/register", h.register, strict)
	api.GET("/oauth/authorize", h.authorize, strict)
	api.POST("/oauth/token", h.token, strict)
	api.POST("/mcp", h.serve, h.requireToken, perGrant)
	api.GET("/mcp", h.methodNotAllowed)
	api.DELETE("/mcp", h.methodNotAllowed)
}

func (h *Handler) BindConsent(g *echo.Group) {
	g.GET("/oauth/requests/:id", h.consentRequest)
	g.POST("/oauth/requests/:id/approve", h.approve)
	g.POST("/oauth/requests/:id/deny", h.deny)
}

func (h *Handler) BindConnections(g *echo.Group) {
	g.GET("", h.connections)
	g.DELETE("/connections/:id", h.revoke)
}

func (h *Handler) resourceMetadata(c *echo.Context) error {
	return c.JSON(http.StatusOK, map[string]any{
		"resource":                 h.svc.ResourceURL(),
		"resource_name":            "Aorta",
		"authorization_servers":    []string{h.svc.Issuer()},
		"scopes_supported":         []string{scopeRead},
		"bearer_methods_supported": []string{"header"},
	})
}

func (h *Handler) serverMetadata(c *echo.Context) error {
	issuer := h.svc.Issuer()
	return c.JSON(http.StatusOK, map[string]any{
		"issuer":                                         issuer,
		"authorization_endpoint":                         issuer + "/oauth/authorize",
		"token_endpoint":                                 issuer + "/oauth/token",
		"registration_endpoint":                          issuer + "/oauth/register",
		"response_types_supported":                       []string{"code"},
		"grant_types_supported":                          []string{"authorization_code", "refresh_token"},
		"code_challenge_methods_supported":               []string{"S256"},
		"token_endpoint_auth_methods_supported":          []string{"none"},
		"scopes_supported":                               []string{scopeRead},
		"authorization_response_iss_parameter_supported": true,
	})
}

func (h *Handler) register(c *echo.Context) error {
	var in RegisterInput
	err := json.NewDecoder(io.LimitReader(c.Request().Body, 8<<10)).Decode(&in)
	if err != nil {
		return c.JSON(http.StatusBadRequest, OAuthError{Error: "invalid_client_metadata", Description: "The body must be JSON client metadata."})
	}
	client, err := h.svc.RegisterClient(c.Request().Context(), in)
	if errors.Is(err, errInvalidRedirect) {
		return c.JSON(http.StatusBadRequest, OAuthError{Error: "invalid_redirect_uri", Description: "redirect_uris must be https URLs (or http on localhost)."})
	}
	if err != nil {
		h.log.ErrorContext(c.Request().Context(), "register mcp client", "error", err)
		return c.JSON(http.StatusInternalServerError, OAuthError{Error: "server_error"})
	}
	return c.JSON(http.StatusCreated, RegisterOutput{
		ClientID: client.ID, ClientName: client.Name, RedirectURIs: client.RedirectURIs,
		ClientIDIssuedAt: time.Now().Unix(), GrantTypes: []string{"authorization_code", "refresh_token"},
		ResponseTypes: []string{"code"}, TokenEndpointAuthMethod: "none",
	})
}

func (h *Handler) authorize(c *echo.Context) error {
	q := c.Request().URL.Query()
	in := AuthorizeInput{
		ResponseType: q.Get("response_type"), ClientID: q.Get("client_id"), RedirectURI: q.Get("redirect_uri"),
		State: q.Get("state"), CodeChallenge: q.Get("code_challenge"), CodeChallengeMethod: q.Get("code_challenge_method"),
	}
	next, err := h.svc.Authorize(c.Request().Context(), in)
	if errors.Is(err, errInvalidClient) {
		return c.String(http.StatusBadRequest, "Unknown client. Remove the Aorta connector from your AI app and add it again.")
	}
	if errors.Is(err, errInvalidRedirect) {
		return c.String(http.StatusBadRequest, "This redirect address is not registered for the client.")
	}
	if err != nil {
		h.log.ErrorContext(c.Request().Context(), "mcp authorize", "error", err)
		return c.String(http.StatusInternalServerError, "Something went wrong. Try again.")
	}
	return c.Redirect(http.StatusFound, next)
}

func (h *Handler) token(c *echo.Context) error {
	c.Response().Header().Set("Cache-Control", "no-store")
	req := c.Request()
	err := req.ParseForm()
	if err != nil {
		return c.JSON(http.StatusBadRequest, OAuthError{Error: "invalid_request"})
	}
	in := TokenInput{
		GrantType: req.PostForm.Get("grant_type"), Code: req.PostForm.Get("code"),
		RedirectURI: req.PostForm.Get("redirect_uri"), ClientID: req.PostForm.Get("client_id"),
		CodeVerifier: req.PostForm.Get("code_verifier"), RefreshToken: req.PostForm.Get("refresh_token"),
	}
	if user, _, ok := req.BasicAuth(); ok && in.ClientID == "" {
		in.ClientID = user
	}
	var out TokenOutput
	switch in.GrantType {
	case "authorization_code":
		out, err = h.svc.ExchangeCode(req.Context(), in)
	case "refresh_token":
		out, err = h.svc.Refresh(req.Context(), in)
	default:
		return c.JSON(http.StatusBadRequest, OAuthError{Error: "unsupported_grant_type"})
	}
	if errors.Is(err, errInvalidGrant) {
		return c.JSON(http.StatusBadRequest, OAuthError{Error: "invalid_grant", Description: "The code or refresh token is invalid, expired or already used."})
	}
	if err != nil {
		h.log.ErrorContext(req.Context(), "mcp token", "error", err)
		return c.JSON(http.StatusInternalServerError, OAuthError{Error: "server_error"})
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) requireToken(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		raw, ok := strings.CutPrefix(c.Request().Header.Get(echo.HeaderAuthorization), "Bearer ")
		var id Identity
		var err error
		if ok {
			id, err = h.svc.Authenticate(c.Request().Context(), strings.TrimSpace(raw))
		}
		if !ok || errors.Is(err, errInvalidToken) {
			c.Response().Header().Set("WWW-Authenticate",
				`Bearer resource_metadata="`+h.svc.Issuer()+`/.well-known/oauth-protected-resource", scope="`+scopeRead+`"`)
			return c.JSON(http.StatusUnauthorized, OAuthError{Error: "invalid_token", Description: "Connect Aorta again."})
		}
		if err != nil {
			h.log.ErrorContext(c.Request().Context(), "mcp authenticate", "error", err)
			return c.JSON(http.StatusInternalServerError, OAuthError{Error: "server_error"})
		}
		c.Set(identityKey, id)
		return next(c)
	}
}

func GrantKey(c *echo.Context) (string, error) {
	id, ok := c.Get(identityKey).(Identity)
	if !ok {
		return "", errInvalidToken
	}
	return "mcp:" + id.GrantID.String(), nil
}

func (h *Handler) serve(c *echo.Context) error {
	id, _ := c.Get(identityKey).(Identity)
	body, err := io.ReadAll(io.LimitReader(c.Request().Body, maxRPCBody))
	if err != nil {
		return c.JSON(http.StatusBadRequest, errorResponse(nil, rpcParseError, "could not read the request"))
	}
	ctx := c.Request().Context()
	if strings.HasPrefix(strings.TrimSpace(string(body)), "[") {
		var batch []rpcRequest
		if json.Unmarshal(body, &batch) != nil || len(batch) == 0 {
			return c.JSON(http.StatusBadRequest, errorResponse(nil, rpcParseError, "invalid JSON"))
		}
		if len(batch) > maxRPCBatch {
			return c.JSON(http.StatusBadRequest, errorResponse(nil, rpcInvalidRequest, "too many requests in one batch"))
		}
		var out []*rpcResponse
		for _, req := range batch {
			if ctx.Err() != nil {
				break
			}
			if resp := h.svc.Dispatch(ctx, id, req); resp != nil {
				out = append(out, resp)
			}
		}
		if len(out) == 0 {
			return c.NoContent(http.StatusAccepted)
		}
		return c.JSON(http.StatusOK, out)
	}
	var req rpcRequest
	if json.Unmarshal(body, &req) != nil {
		return c.JSON(http.StatusBadRequest, errorResponse(nil, rpcParseError, "invalid JSON"))
	}
	resp := h.svc.Dispatch(ctx, id, req)
	if resp == nil {
		return c.NoContent(http.StatusAccepted)
	}
	return c.JSON(http.StatusOK, resp)
}

func (h *Handler) methodNotAllowed(c *echo.Context) error {
	c.Response().Header().Set("Allow", http.MethodPost)
	return c.NoContent(http.StatusMethodNotAllowed)
}

func requestID(c *echo.Context) (uuid.UUID, error) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		return uuid.UUID{}, ErrRequestNotFound
	}
	return id, nil
}

func (h *Handler) consentRequest(c *echo.Context) error {
	who, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	id, err := requestID(c)
	if err != nil {
		return err
	}
	out, err := h.svc.ConsentRequest(c.Request().Context(), who.UserID, id)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) approve(c *echo.Context) error {
	who, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	id, err := requestID(c)
	if err != nil {
		return err
	}
	next, err := h.svc.Approve(c.Request().Context(), who.UserID, id)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, RedirectOutput{RedirectURL: next})
}

func (h *Handler) deny(c *echo.Context) error {
	who, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	id, err := requestID(c)
	if err != nil {
		return err
	}
	next, err := h.svc.Deny(c.Request().Context(), who.UserID, id)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, RedirectOutput{RedirectURL: next})
}

func (h *Handler) connections(c *echo.Context) error {
	who, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	out, err := h.svc.Connections(c.Request().Context(), who.UserID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, out)
}

func (h *Handler) revoke(c *echo.Context) error {
	who, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	grantID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		return ErrConnectionNotFound
	}
	err = h.svc.Revoke(c.Request().Context(), who.UserID, grantID)
	if err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}
