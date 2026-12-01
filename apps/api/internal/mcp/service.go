package mcp

import (
	"aorta/internal/platform/database"
	"aorta/internal/platform/secure"
	"cmp"
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"log/slog"
	"maps"
	"net/url"
	"slices"
	"strings"
	"time"
	"uuid"
)

type Deps struct {
	Store  *Store
	Tx     database.Transactor
	Data   *Data
	Origin string
	Log    *slog.Logger
	Now    func() time.Time
}

type Service struct {
	store  *Store
	tx     database.Transactor
	data   *Data
	origin string
	issuer string
	appURL string
	log    *slog.Logger
	now    func() time.Time
}

func NewService(d Deps) *Service {
	origin := strings.TrimRight(d.Origin, "/")
	return &Service{
		store: d.Store, tx: d.Tx, data: d.Data, origin: origin, issuer: origin + "/api", appURL: origin + "/app",
		log: d.Log.With("module", "mcp"), now: d.Now,
	}
}

func (s *Service) Issuer() string      { return s.issuer }
func (s *Service) ResourceURL() string { return s.issuer + "/mcp" }

func (s *Service) RegisterClient(ctx context.Context, in RegisterInput) (Client, error) {
	err := validRedirects(in.RedirectURIs)
	if err != nil {
		return Client{}, err
	}
	name := []rune(cmp.Or(strings.TrimSpace(in.ClientName), "AI app"))
	c := Client{ID: "aoc_" + secure.NewToken()[:32], Name: string(name[:min(len(name), maxClientName)]), RedirectURIs: in.RedirectURIs}
	return c, s.store.InsertClient(ctx, c)
}

func (s *Service) Authorize(ctx context.Context, in AuthorizeInput) (string, error) {
	c, err := s.store.Client(ctx, in.ClientID)
	if err != nil {
		return "", err
	}
	if !slices.Contains(c.RedirectURIs, in.RedirectURI) {
		return "", errInvalidRedirect
	}
	if in.ResponseType != "code" {
		return redirectError(in.RedirectURI, in.State, "unsupported_response_type"), nil
	}
	if in.CodeChallengeMethod != "S256" || len(in.CodeChallenge) < 43 || len(in.CodeChallenge) > 128 || len(in.State) > maxStateLen {
		return redirectError(in.RedirectURI, in.State, "invalid_request"), nil
	}
	id, err := s.store.InsertRequest(ctx, authRequest{
		ClientID: c.ID, RedirectURI: in.RedirectURI, State: in.State, CodeChallenge: in.CodeChallenge,
		ExpiresAt: s.now().Add(requestTTL),
	})
	if err != nil {
		return "", err
	}
	return s.appURL + "/oauth/consent?request=" + id.String(), nil
}

func (s *Service) ConsentRequest(ctx context.Context, userID, requestID uuid.UUID) (ConsentOutput, error) {
	req, err := s.store.ViewRequest(ctx, requestID, userID)
	if err != nil {
		return ConsentOutput{}, err
	}
	return ConsentOutput{ClientName: req.ClientName, RedirectHost: hostOf(req.RedirectURI), Verified: verified(req.RedirectURI)}, nil
}

func (s *Service) Approve(ctx context.Context, userID, requestID uuid.UUID) (string, error) {
	code := secure.NewToken()
	var req authRequest
	err := s.tx.InTx(ctx, func(ctx context.Context) error {
		var err error
		req, err = s.store.ConsumeRequest(ctx, requestID, userID)
		if err != nil {
			return err
		}
		grantID, err := s.store.InsertGrant(ctx, req.ClientID, userID)
		if err != nil {
			return err
		}
		return s.store.InsertToken(ctx, secure.HashToken(code), kindCode, grantID, req.RedirectURI, req.CodeChallenge, s.now().Add(codeTTL))
	})
	if err != nil {
		return "", err
	}
	return withQuery(req.RedirectURI, url.Values{"code": {code}, "state": {req.State}, "iss": {s.issuer}}), nil
}

func (s *Service) Deny(ctx context.Context, userID, requestID uuid.UUID) (string, error) {
	req, err := s.store.ConsumeRequest(ctx, requestID, userID)
	if err != nil {
		return "", err
	}
	return redirectError(req.RedirectURI, req.State, "access_denied"), nil
}

func (s *Service) ExchangeCode(ctx context.Context, in TokenInput) (TokenOutput, error) {
	t, err := s.consume(ctx, in.Code, kindCode)
	if err != nil {
		return TokenOutput{}, err
	}
	if t.ClientID != in.ClientID || t.RedirectURI != in.RedirectURI || !pkceMatches(t.CodeChallenge, in.CodeVerifier) {
		return TokenOutput{}, errInvalidGrant
	}
	return s.issueTokens(ctx, t.GrantID)
}

func (s *Service) Refresh(ctx context.Context, in TokenInput) (TokenOutput, error) {
	if in.ClientID == "" {
		return TokenOutput{}, errInvalidGrant
	}
	t, err := s.consume(ctx, in.RefreshToken, kindRefresh)
	if err != nil {
		return TokenOutput{}, err
	}
	if t.ClientID != in.ClientID {
		return TokenOutput{}, errInvalidGrant
	}
	return s.issueTokens(ctx, t.GrantID)
}

func (s *Service) consume(ctx context.Context, raw, kind string) (token, error) {
	hash := secure.HashToken(raw)
	t, err := s.store.ConsumeToken(ctx, hash, kind)
	if errors.Is(err, errInvalidGrant) {
		revokeErr := s.store.RevokeGrantOfSpentToken(ctx, hash, kind)
		if revokeErr != nil {
			s.log.ErrorContext(ctx, "revoke replayed grant", "error", revokeErr)
		}
	}
	return t, err
}

func (s *Service) issueTokens(ctx context.Context, grantID uuid.UUID) (TokenOutput, error) {
	access, refresh := "aom_"+secure.NewToken(), "aor_"+secure.NewToken()
	now := s.now()
	err := s.tx.InTx(ctx, func(ctx context.Context) error {
		err := s.store.InsertToken(ctx, secure.HashToken(access), kindAccess, grantID, "", "", now.Add(accessTTL))
		if err != nil {
			return err
		}
		return s.store.InsertToken(ctx, secure.HashToken(refresh), kindRefresh, grantID, "", "", now.Add(refreshTTL))
	})
	if err != nil {
		return TokenOutput{}, err
	}
	return TokenOutput{AccessToken: access, TokenType: "Bearer", ExpiresIn: int(accessTTL.Seconds()), RefreshToken: refresh, Scope: scopeRead}, nil
}

func (s *Service) Authenticate(ctx context.Context, raw string) (Identity, error) {
	t, err := s.store.AccessToken(ctx, secure.HashToken(raw))
	if err != nil {
		return Identity{}, err
	}
	if t.LastUsedAt == nil || s.now().Sub(*t.LastUsedAt) > touchThrottle {
		err = s.store.TouchGrant(ctx, t.GrantID)
		if err != nil {
			s.log.WarnContext(ctx, "touch mcp grant", "error", err)
		}
	}
	return Identity{GrantID: t.GrantID, UserID: t.UserID}, nil
}

func (s *Service) Connections(ctx context.Context, userID uuid.UUID) (ServerOutput, error) {
	list, err := s.store.Connections(ctx, userID)
	if err != nil {
		return ServerOutput{}, err
	}
	out := ServerOutput{URL: s.ResourceURL(), Connections: make([]ConnectionOutput, 0, len(list))}
	for _, c := range list {
		out.Connections = append(out.Connections, ConnectionOutput(c))
	}
	return out, nil
}

func (s *Service) Revoke(ctx context.Context, userID, grantID uuid.UUID) error {
	return s.store.RevokeGrant(ctx, userID, grantID)
}

func (s *Service) Purge(ctx context.Context) error {
	return s.store.PurgeExpired(ctx)
}

func pkceMatches(challenge, verifier string) bool {
	if len(verifier) < 43 || len(verifier) > 128 {
		return false
	}
	sum := sha256.Sum256([]byte(verifier))
	return subtle.ConstantTimeCompare([]byte(base64.RawURLEncoding.EncodeToString(sum[:])), []byte(challenge)) == 1
}

func validRedirects(uris []string) error {
	if len(uris) == 0 || len(uris) > maxRedirectURIs {
		return errInvalidRedirect
	}
	for _, raw := range uris {
		u, err := url.Parse(raw)
		if err != nil || len(raw) > maxURILen || u.Fragment != "" || u.User != nil || u.Host == "" {
			return errInvalidRedirect
		}
		loopback := slices.Contains([]string{"localhost", "127.0.0.1", "::1"}, u.Hostname())
		if u.Scheme != "https" && (u.Scheme != "http" || !loopback) {
			return errInvalidRedirect
		}
	}
	return nil
}

func redirectError(redirectURI, state, code string) string {
	q := url.Values{"error": {code}}
	if state != "" {
		q.Set("state", state)
	}
	return withQuery(redirectURI, q)
}

func withQuery(raw string, extra url.Values) string {
	u, err := url.Parse(raw)
	if err != nil {
		return raw
	}
	q := u.Query()
	maps.Copy(q, extra)
	u.RawQuery = q.Encode()
	return u.String()
}

func verified(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "https" && slices.Contains(verifiedHosts, u.Hostname())
}

func hostOf(raw string) string {
	u, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	return u.Host
}
