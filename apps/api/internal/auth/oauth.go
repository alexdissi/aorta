package auth

import (
	"aorta/internal/platform/flow"
	"aorta/internal/platform/httpx"
	"aorta/internal/platform/secure"
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"uuid"

	"golang.org/x/oauth2"
)

const oauthPrefix = "oauth:"

type OAuthProvider interface {
	Name() string
	AuthURL(state, verifier string) string
	Profile(ctx context.Context, code, verifier string) (ExternalProfile, error)
}

type OAuthIntent string

const (
	IntentLogin OAuthIntent = "login"
	IntentLink  OAuthIntent = "link"
)

type pendingOAuth struct {
	Provider string      `json:"provider"`
	Verifier string      `json:"verifier"`
	Intent   OAuthIntent `json:"intent"`
	UserID   uuid.UUID   `json:"user_id"`
}

type OAuthStart struct {
	URL   string
	State string
}

type OAuthCallback struct {
	Provider    string
	State       string
	Code        string
	Error       string
	CookieState string
	Current     *httpx.Identity
	From        httpx.Client
}

type OAuthResult struct {
	Intent  OAuthIntent
	Session *IssuedSession
}

func (s *Service) provider(name string) (OAuthProvider, error) {
	p, ok := s.providers[name]
	if !ok {
		return nil, ErrUnknownProvider
	}
	return p, nil
}

func (s *Service) StartOAuth(ctx context.Context, providerName string, intent OAuthIntent, current *httpx.Identity) (OAuthStart, error) {
	p, err := s.provider(providerName)
	if err != nil {
		return OAuthStart{}, err
	}
	pending := pendingOAuth{Provider: p.Name(), Verifier: oauth2.GenerateVerifier(), Intent: IntentLogin}
	if intent == IntentLink {
		if current == nil {
			return OAuthStart{}, httpx.ErrUnauthenticated
		}
		err = s.RequireRecent(*current)
		if err != nil {
			return OAuthStart{}, err
		}
		pending.Intent, pending.UserID = IntentLink, current.UserID
	}
	state := secure.NewToken()
	err = s.flows.Put(ctx, oauthPrefix+state, pending, flowTTL)
	if err != nil {
		return OAuthStart{}, err
	}
	return OAuthStart{URL: p.AuthURL(state, pending.Verifier), State: state}, nil
}

func (s *Service) FinishOAuth(ctx context.Context, in OAuthCallback) (OAuthResult, error) {
	if in.State == "" || subtle.ConstantTimeCompare([]byte(in.State), []byte(in.CookieState)) != 1 {
		return OAuthResult{Intent: IntentLogin}, OAuthInvalidState
	}
	pending, _, err := flow.Take[pendingOAuth](ctx, s.flows, oauthPrefix+in.State)
	if errors.Is(err, flow.ErrNotFound) || (err == nil && pending.Provider != in.Provider) {
		return OAuthResult{Intent: IntentLogin}, OAuthInvalidState
	}
	if err != nil {
		return OAuthResult{Intent: IntentLogin}, err
	}
	result := OAuthResult{Intent: pending.Intent}
	if in.Error != "" || in.Code == "" {
		return result, OAuthDenied
	}
	p, err := s.provider(pending.Provider)
	if err != nil {
		return result, err
	}
	profile, err := p.Profile(ctx, in.Code, pending.Verifier)
	if err != nil {
		s.log.WarnContext(ctx, "oauth profile exchange failed", "provider", p.Name(), "error", err)
		return result, OAuthFailed
	}
	if profile.Subject == "" {
		return result, OAuthFailed
	}
	if pending.Intent == IntentLink {
		if in.Current == nil || in.Current.UserID != pending.UserID {
			return result, OAuthInvalidState
		}
		return result, s.linkIdentity(ctx, pending.UserID, p.Name(), profile)
	}
	issued, err := s.signInWith(ctx, p.Name(), profile, in.From)
	if err != nil {
		return result, err
	}
	result.Session = &issued
	return result, nil
}

func (s *Service) linkIdentity(ctx context.Context, userID uuid.UUID, provider string, profile ExternalProfile) error {
	err := s.store.InsertIdentity(ctx, userID, provider, profile)
	if errors.Is(err, errIdentityTaken) {
		owner, lookupErr := s.store.UserIDByIdentity(ctx, provider, profile.Subject)
		if lookupErr == nil && owner == userID {
			return nil
		}
		return OAuthAlreadyLinked
	}
	return err
}

func (s *Service) signInWith(ctx context.Context, provider string, profile ExternalProfile, from httpx.Client) (IssuedSession, error) {
	method := Method(provider)
	userID, err := s.store.UserIDByIdentity(ctx, provider, profile.Subject)
	switch {
	case err == nil:
		err = s.store.TouchIdentity(ctx, provider, profile.Subject, profile.Email)
		if err != nil {
			s.log.ErrorContext(ctx, "touch identity", "error", err)
		}
		return s.openSession(ctx, userID, method, ClientWeb, from)
	case !errors.Is(err, errIdentityNotFound):
		return IssuedSession{}, err
	}
	if !profile.EmailVerified || profile.Email == "" {
		return IssuedSession{}, OAuthEmailUnverified
	}
	email := normalizeEmail(profile.Email)
	existing, err := s.store.UserByEmail(ctx, email)
	switch {
	case err == nil:
		if !existing.EmailVerified {
			return IssuedSession{}, OAuthAccountExists
		}
		var issued IssuedSession
		err = s.tx.InTx(ctx, func(ctx context.Context) error {
			err := s.store.InsertIdentity(ctx, existing.ID, provider, profile)
			if err != nil {
				return err
			}
			issued, err = s.openSession(ctx, existing.ID, method, ClientWeb, from)
			return err
		})
		if errors.Is(err, errIdentityTaken) {
			return IssuedSession{}, OAuthAccountExists
		}
		return issued, err
	case !errors.Is(err, errUserNotFound):
		return IssuedSession{}, err
	}
	var avatar *string
	if profile.AvatarURL != "" {
		avatar = &profile.AvatarURL
	}
	issued, err := s.createAccount(ctx, newAccount{Email: email, EmailVerified: true, DisplayName: truncate(profile.Name, maxDisplayName), AvatarURL: avatar, Locale: "fr"},
		func(ctx context.Context, userID uuid.UUID) error {
			return s.store.InsertIdentity(ctx, userID, provider, profile)
		},
		method, ClientWeb, from)
	if errors.Is(err, errEmailTaken) || errors.Is(err, errIdentityTaken) {
		return IssuedSession{}, OAuthAccountExists
	}
	if err != nil {
		return IssuedSession{}, fmt.Errorf("create account from %s: %w", provider, err)
	}
	return issued, nil
}

func (s *Service) UnlinkProvider(ctx context.Context, id httpx.Identity, providerName string) error {
	_, err := s.provider(providerName)
	if err != nil {
		return err
	}
	err = s.RequireRecent(id)
	if err != nil {
		return err
	}
	return s.removeMethod(ctx, id.UserID, func(ctx context.Context) error {
		return s.store.DeleteIdentity(ctx, id.UserID, providerName)
	})
}

func (s *Service) Providers() []string {
	out := make([]string, 0, len(s.providers))
	for name := range s.providers {
		out = append(out, name)
	}
	return out
}

func truncate(v string, max int) string {
	r := []rune(v)
	if len(r) > max {
		return string(r[:max])
	}
	return v
}
