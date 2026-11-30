package connections

import (
	"aorta/internal/platform/database"
	"aorta/internal/platform/flow"
	"aorta/internal/platform/secure"
	"context"
	"crypto/subtle"
	"errors"
	"log/slog"
	"slices"
	"time"
	"uuid"

	"golang.org/x/oauth2"
)

const (
	connectPrefix  = "connect:"
	connectFlowTTL = 10 * time.Minute
	revokeTimeout  = 10 * time.Second
	refreshMargin  = 2 * time.Minute
)

type Deps struct {
	Store     *Store
	Flows     *flow.Store
	Tx        database.Transactor
	Sealer    *secure.Sealer
	Providers []Provider
	Log       *slog.Logger
	Now       func() time.Time
}

type Service struct {
	store     *Store
	flows     *flow.Store
	tx        database.Transactor
	sealer    *secure.Sealer
	providers map[string]Provider
	order     []string
	log       *slog.Logger
	now       func() time.Time
	connected func(Claim)
}

func NewService(d Deps) *Service {
	providers := make(map[string]Provider, len(d.Providers))
	order := make([]string, 0, len(d.Providers))
	for _, p := range d.Providers {
		providers[p.ID()] = p
		order = append(order, p.ID())
	}
	return &Service{
		store: d.Store, flows: d.Flows, tx: d.Tx, sealer: d.Sealer, providers: providers, order: order,
		log: d.Log.With("module", "connections"), now: d.Now, connected: func(Claim) {},
	}
}

func (s *Service) OnConnected(fn func(Claim)) {
	s.connected = fn
}

type pendingConnect struct {
	UserID   uuid.UUID `json:"user_id"`
	Provider string    `json:"provider"`
	Verifier string    `json:"verifier"`
}

type Start struct {
	URL   string
	State string
}

type Callback struct {
	UserID      uuid.UUID
	Provider    string
	State       string
	CookieState string
	Code        string
	Error       string
}

func (s *Service) provider(id string) (Provider, error) {
	p, ok := s.providers[id]
	if !ok {
		return nil, ErrUnknownProvider
	}
	return p, nil
}

func (s *Service) Providers(ctx context.Context, userID uuid.UUID) ([]ProviderOutput, error) {
	live, err := s.store.List(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make([]ProviderOutput, 0, len(s.order))
	for _, id := range s.order {
		item := ProviderOutput{ID: id, Name: s.providers[id].Name()}
		if i := slices.IndexFunc(live, func(c Connection) bool { return c.Provider == id }); i >= 0 {
			c := toOutput(live[i])
			item.Connection = &c
		}
		out = append(out, item)
	}
	return out, nil
}

func (s *Service) List(ctx context.Context, userID uuid.UUID) ([]ConnectionOutput, error) {
	live, err := s.store.List(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make([]ConnectionOutput, len(live))
	for i, c := range live {
		out[i] = toOutput(c)
	}
	return out, nil
}

func (s *Service) Start(ctx context.Context, userID uuid.UUID, providerID string) (Start, error) {
	p, err := s.provider(providerID)
	if err != nil {
		return Start{}, err
	}
	state := secure.NewToken()
	verifier := oauth2.GenerateVerifier()
	err = s.flows.Put(ctx, connectPrefix+state, pendingConnect{UserID: userID, Provider: p.ID(), Verifier: verifier}, connectFlowTTL)
	if err != nil {
		return Start{}, err
	}
	return Start{URL: p.AuthURL(state, verifier), State: state}, nil
}

func (s *Service) Finish(ctx context.Context, in Callback) (ConnectionOutput, error) {
	if in.State == "" || subtle.ConstantTimeCompare([]byte(in.State), []byte(in.CookieState)) != 1 {
		return ConnectionOutput{}, ConnectInvalidState
	}
	pending, _, err := flow.Take[pendingConnect](ctx, s.flows, connectPrefix+in.State)
	if errors.Is(err, flow.ErrNotFound) {
		return ConnectionOutput{}, ConnectInvalidState
	}
	if err != nil {
		return ConnectionOutput{}, err
	}
	if pending.UserID != in.UserID || pending.Provider != in.Provider {
		return ConnectionOutput{}, ConnectInvalidState
	}
	if in.Error != "" || in.Code == "" {
		return ConnectionOutput{}, ConnectDenied
	}
	p, err := s.provider(pending.Provider)
	if err != nil {
		return ConnectionOutput{}, err
	}
	grant, err := p.Exchange(ctx, in.Code, pending.Verifier)
	if err != nil || grant.AccessToken == "" {
		s.log.WarnContext(ctx, "health provider exchange failed", "provider", p.ID(), "error", err)
		return ConnectionOutput{}, ConnectFailed
	}
	access := s.sealer.Seal(grant.AccessToken)
	var refresh *string
	if grant.RefreshToken != "" {
		sealed := s.sealer.Seal(grant.RefreshToken)
		refresh = &sealed
	}
	var saved Connection
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		existing, err := s.store.ByProvider(ctx, in.UserID, p.ID())
		switch {
		case err == nil:
			saved, err = s.store.Reauthorize(ctx, existing.ID, grant)
		case errors.Is(err, errNoConnection):
			saved, err = s.store.Insert(ctx, in.UserID, p.ID(), grant)
		}
		if err != nil {
			return err
		}
		return s.store.SaveSecret(ctx, saved.ID, access, refresh, grant.ExpiresAt)
	})
	if err != nil {
		return ConnectionOutput{}, err
	}
	s.connected(Claim{ConnectionID: saved.ID, UserID: saved.UserID, Provider: saved.Provider, Backfilled: saved.BackfilledAt != nil})
	return toOutput(saved), nil
}

func (s *Service) Disconnect(ctx context.Context, userID, connectionID uuid.UUID) error {
	secret, err := s.store.Delete(ctx, userID, connectionID)
	if err != nil {
		return err
	}
	s.revokeAtProvider(ctx, secret)
	return nil
}

func (s *Service) DisconnectAll(ctx context.Context, userID uuid.UUID) error {
	live, err := s.store.List(ctx, userID)
	if err != nil {
		return err
	}
	for _, c := range live {
		err = s.Disconnect(ctx, userID, c.ID)
		if err != nil && !errors.Is(err, ErrConnectionNotFound) {
			return err
		}
	}
	return nil
}

func (s *Service) revokeAtProvider(ctx context.Context, secret revokedSecret) {
	p, ok := s.providers[secret.Provider]
	if !ok || secret.AccessToken == nil {
		return
	}
	token, err := s.sealer.Open(*secret.AccessToken)
	if secret.RefreshToken != nil {
		token, err = s.sealer.Open(*secret.RefreshToken)
	}
	if err != nil {
		s.log.ErrorContext(ctx, "open revoked connection secret", "provider", secret.Provider, "error", err)
		return
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), revokeTimeout)
	defer cancel()
	err = p.Revoke(ctx, token)
	if err != nil {
		s.log.WarnContext(ctx, "revoke at health provider", "provider", secret.Provider, "error", err)
	}
}

func (s *Service) ClaimDue(ctx context.Context, every, stale time.Duration, limit int) ([]Claim, error) {
	return s.store.ClaimDue(ctx, claimWindow{Every: every, Stale: stale, Limit: limit})
}

func (s *Service) Claim(ctx context.Context, userID, connectionID uuid.UUID, stale time.Duration) (Claim, error) {
	c, err := s.store.ClaimOne(ctx, userID, connectionID, stale)
	if !errors.Is(err, errNoConnection) {
		return c, err
	}
	status, err := s.store.Status(ctx, userID, connectionID)
	if err != nil {
		return Claim{}, err
	}
	if status == StatusReauthRequired {
		return Claim{}, ErrReauthRequired
	}
	return Claim{}, ErrSyncRunning
}

func (s *Service) AccessToken(ctx context.Context, c Claim) (string, error) {
	sealed, err := s.store.Secret(ctx, c.ConnectionID)
	if err != nil {
		return "", err
	}
	fresh := sealed.ExpiresAt == nil || sealed.ExpiresAt.After(s.now().Add(refreshMargin))
	if fresh || sealed.RefreshToken == nil {
		return s.sealer.Open(sealed.AccessToken)
	}
	p, err := s.provider(c.Provider)
	if err != nil {
		return "", err
	}
	refresh, err := s.sealer.Open(*sealed.RefreshToken)
	if err != nil {
		return "", err
	}
	grant, err := p.Refresh(ctx, refresh)
	if errors.Is(err, ErrGrantRevoked) {
		return "", ErrReauthRequired
	}
	if err != nil {
		return "", err
	}
	var rotated *string
	if grant.RefreshToken != "" {
		sealedRefresh := s.sealer.Seal(grant.RefreshToken)
		rotated = &sealedRefresh
	}
	err = s.store.SaveSecret(ctx, c.ConnectionID, s.sealer.Seal(grant.AccessToken), rotated, grant.ExpiresAt)
	if err != nil {
		return "", err
	}
	return grant.AccessToken, nil
}

func (s *Service) SyncSucceeded(ctx context.Context, c Claim) error {
	return s.store.FinishSync(ctx, c.ConnectionID, StatusActive, nil)
}

func (s *Service) SyncFailed(ctx context.Context, c Claim, reason string, reauth bool) error {
	status := StatusActive
	if reauth {
		status = StatusReauthRequired
	}
	return s.store.FinishSync(ctx, c.ConnectionID, status, &reason)
}
