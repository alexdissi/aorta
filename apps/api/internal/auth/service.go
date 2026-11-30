package auth

import (
	"aorta/internal/platform/database"
	"aorta/internal/platform/flow"
	"aorta/internal/platform/httpx"
	"aorta/internal/platform/mail"
	"aorta/internal/platform/secure"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"
	"uuid"

	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"
)

type Config struct {
	AppURL        string
	RPID          string
	RPDisplayName string
	RPOrigins     []string
}

type Deps struct {
	Store     *Store
	Flows     *flow.Store
	Tx        database.Transactor
	Mail      mail.Sender
	Providers []OAuthProvider
	Config    Config
	Log       *slog.Logger
}

type Service struct {
	store     *Store
	flows     *flow.Store
	tx        database.Transactor
	mail      mail.Sender
	providers map[string]OAuthProvider
	webauthn  *webauthn.WebAuthn
	appURL    string
	now       func() time.Time
	log       *slog.Logger
}

func NewService(d Deps) (*Service, error) {
	w, err := webauthn.New(&webauthn.Config{
		RPID:          d.Config.RPID,
		RPDisplayName: d.Config.RPDisplayName,
		RPOrigins:     d.Config.RPOrigins,
		AuthenticatorSelection: protocol.AuthenticatorSelection{
			ResidentKey:      protocol.ResidentKeyRequirementRequired,
			UserVerification: protocol.VerificationRequired,
		},
	})
	if err != nil {
		return nil, fmt.Errorf("auth: configure webauthn: %w", err)
	}
	providers := make(map[string]OAuthProvider, len(d.Providers))
	for _, p := range d.Providers {
		providers[p.Name()] = p
	}
	return &Service{
		store:     d.Store,
		flows:     d.Flows,
		tx:        d.Tx,
		mail:      d.Mail,
		providers: providers,
		webauthn:  w,
		appURL:    d.Config.AppURL,
		now:       d.Store.Now,
		log:       d.Log.With("module", "auth"),
	}, nil
}

func (s *Service) openSession(ctx context.Context, userID uuid.UUID, method Method, client Client, from httpx.Client) (IssuedSession, error) {
	token := secure.NewToken()
	now := s.now()
	session := Session{
		UserID:    userID,
		Method:    method,
		Client:    client,
		IPAddress: from.IP,
		UserAgent: from.UserAgent,
		CreatedAt: now,
		ExpiresAt: now.Add(SessionTTL),
	}
	err := s.tx.InTx(ctx, func(ctx context.Context) error {
		err := s.store.InsertSession(ctx, session, secure.HashToken(token))
		if err != nil {
			return err
		}
		return s.store.PruneSessions(ctx, userID, maxSessionsPerUser)
	})
	if err != nil {
		return IssuedSession{}, err
	}
	return IssuedSession{Token: token, Client: client, ExpiresAt: session.ExpiresAt}, nil
}

func (s *Service) createAccount(ctx context.Context, a newAccount, attach func(ctx context.Context, userID uuid.UUID) error, method Method, client Client, from httpx.Client) (IssuedSession, error) {
	var issued IssuedSession
	err := s.tx.InTx(ctx, func(ctx context.Context) error {
		userID, err := s.store.InsertUser(ctx, a)
		if err != nil {
			return err
		}
		err = attach(ctx, userID)
		if err != nil {
			return err
		}
		issued, err = s.openSession(ctx, userID, method, client, from)
		return err
	})
	if err != nil {
		return IssuedSession{}, err
	}
	return issued, nil
}

func (s *Service) Authenticate(ctx context.Context, token string) (httpx.Identity, error) {
	if token == "" {
		return httpx.Identity{}, httpx.ErrUnauthenticated
	}
	session, err := s.store.SessionByHash(ctx, secure.HashToken(token))
	if errors.Is(err, errNoSession) {
		return httpx.Identity{}, httpx.ErrUnauthenticated
	}
	if err != nil {
		return httpx.Identity{}, err
	}
	now := s.now()
	if now.Sub(session.LastSeenAt) >= sessionTouchInterval {
		expiresAt := now.Add(SessionTTL)
		if limit := session.CreatedAt.Add(SessionMaxLifetime); limit.Before(expiresAt) {
			expiresAt = limit
		}
		err = s.store.TouchSession(ctx, session.ID, now, expiresAt)
		if err != nil {
			s.log.ErrorContext(ctx, "touch session", "error", err)
		}
	}
	return httpx.Identity{UserID: session.UserID, SessionID: session.ID, SignedInAt: session.CreatedAt, SessionToken: token}, nil
}

func (s *Service) Logout(ctx context.Context, token string) error {
	if token == "" {
		return nil
	}
	return s.store.DeleteSessionByHash(ctx, secure.HashToken(token))
}

func (s *Service) ListSessions(ctx context.Context, id httpx.Identity) ([]SessionItem, error) {
	sessions, err := s.store.ListSessions(ctx, id.UserID)
	if err != nil {
		return nil, err
	}
	out := make([]SessionItem, len(sessions))
	for i, sn := range sessions {
		out[i] = SessionItem{
			ID: sn.ID, Method: sn.Method, Client: sn.Client, IPAddress: sn.IPAddress, UserAgent: sn.UserAgent,
			CreatedAt: sn.CreatedAt, LastSeenAt: sn.LastSeenAt, Current: sn.ID == id.SessionID,
		}
	}
	return out, nil
}

func (s *Service) RevokeSession(ctx context.Context, id httpx.Identity, sessionID uuid.UUID) error {
	return s.store.DeleteSession(ctx, id.UserID, sessionID)
}

func (s *Service) RevokeOtherSessions(ctx context.Context, id httpx.Identity) error {
	return s.store.DeleteUserSessions(ctx, id.UserID, id.SessionID)
}

func (s *Service) Methods(ctx context.Context, userID uuid.UUID) (MethodsOutput, error) {
	m, err := s.store.SignInMethods(ctx, userID)
	if err != nil {
		return MethodsOutput{}, err
	}
	return MethodsOutput(m), nil
}

func (s *Service) ForgetUser(ctx context.Context, email string) error {
	email = normalizeEmail(email)
	err := s.store.ForgetEmail(ctx, email)
	if err != nil {
		return err
	}
	return s.flows.DeleteKeysEndingWith(ctx, ":"+email)
}

func (s *Service) RequireRecent(id httpx.Identity) error {
	if s.now().Sub(id.SignedInAt) > RecentSignInWindow {
		return ErrReauthRequired
	}
	return nil
}

func (s *Service) removeMethod(ctx context.Context, userID uuid.UUID, remove func(ctx context.Context) error) error {
	return s.tx.InTx(ctx, func(ctx context.Context) error {
		err := s.store.LockUser(ctx, userID)
		if err != nil {
			return err
		}
		methods, err := s.store.SignInMethods(ctx, userID)
		if err != nil {
			return err
		}
		if methods.count() <= 1 {
			return ErrLastMethod
		}
		return remove(ctx)
	})
}

func (s *Service) notify(ctx context.Context, m mail.Message) {
	err := s.mail.Send(ctx, m)
	if err != nil {
		s.log.ErrorContext(ctx, "send notice email", "error", err, "subject", m.Subject)
	}
}

func (s *Service) Cleanup(ctx context.Context) error {
	_, err := s.store.DeleteExpiredSessions(ctx)
	if err != nil {
		return err
	}
	_, err = s.store.DeleteExpiredCounters(ctx)
	if err != nil {
		return err
	}
	_, err = s.flows.DeleteExpired(ctx)
	return err
}
