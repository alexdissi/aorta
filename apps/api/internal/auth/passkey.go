package auth

import (
	"aorta/internal/platform/flow"
	"aorta/internal/platform/httpx"
	"aorta/internal/platform/secure"
	"bytes"
	"context"
	"errors"
	"fmt"
	"math"
	"strings"
	"uuid"

	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"
)

const (
	passkeyRegPrefix     = "pkreg:"
	passkeyRegDonePrefix = "pkregdone:"
	passkeyLoginPrefix   = "pklogin:"
	passkeyAddPrefix     = "pkadd:"
	defaultPasskeyName   = "Passkey"
)

type pendingPasskeyRegistration struct {
	otpGate
	DisplayName string `json:"display_name"`
	Locale      string `json:"locale"`
}

type passkeyCeremony struct {
	UserID      uuid.UUID             `json:"user_id"`
	Email       string                `json:"email"`
	DisplayName string                `json:"display_name"`
	Locale      string                `json:"locale"`
	Session     *webauthn.SessionData `json:"session"`
}

type webauthnUser struct {
	id          uuid.UUID
	email       string
	displayName string
	credentials []webauthn.Credential
}

func (u *webauthnUser) WebAuthnID() []byte {
	id := u.id
	return id[:]
}

func (u *webauthnUser) WebAuthnName() string { return u.email }

func (u *webauthnUser) WebAuthnDisplayName() string {
	if u.displayName != "" {
		return u.displayName
	}
	return u.email
}

func (u *webauthnUser) WebAuthnCredentials() []webauthn.Credential { return u.credentials }

func toWebauthnUser(id uuid.UUID, email, displayName string, keys []Passkey) *webauthnUser {
	creds := make([]webauthn.Credential, len(keys))
	for i, k := range keys {
		transports := make([]protocol.AuthenticatorTransport, len(k.Transports))
		for j, t := range k.Transports {
			transports[j] = protocol.AuthenticatorTransport(t)
		}
		creds[i] = webauthn.Credential{
			ID:              k.CredentialID,
			PublicKey:       k.PublicKey,
			AttestationType: k.AttestationType,
			Transport:       transports,
			Flags:           webauthn.CredentialFlags{BackupEligible: k.BackupEligible, BackupState: k.BackupState},
			Authenticator:   webauthn.Authenticator{AAGUID: k.AAGUID, SignCount: signCount(k.SignCount)},
		}
	}
	return &webauthnUser{id: id, email: email, displayName: displayName, credentials: creds}
}

func passkeyFrom(userID uuid.UUID, c *webauthn.Credential, name string) Passkey {
	transports := make([]string, len(c.Transport))
	for i, t := range c.Transport {
		transports[i] = string(t)
	}
	name = strings.TrimSpace(name)
	if name == "" || len([]rune(name)) > maxPasskeyName {
		name = defaultPasskeyName
	}
	return Passkey{
		UserID:          userID,
		CredentialID:    c.ID,
		PublicKey:       c.PublicKey,
		AttestationType: c.AttestationType,
		AAGUID:          c.Authenticator.AAGUID,
		SignCount:       int64(c.Authenticator.SignCount),
		BackupEligible:  c.Flags.BackupEligible,
		BackupState:     c.Flags.BackupState,
		Transports:      transports,
		Name:            name,
	}
}

func (s *Service) PasskeyRegister(ctx context.Context, in PasskeyRegisterInput) error {
	email := normalizeEmail(in.Email)
	reserved, err := s.store.ReserveOTPSend(ctx, passkeyRegPrefix+email)
	if err != nil {
		return err
	}
	if !reserved {
		return ErrTooManyAttempts
	}
	locale := localeOr(in.Locale)
	_, err = s.store.UserByEmail(ctx, email)
	switch {
	case err == nil:
		s.notify(ctx, accountExistsEmail(email, locale, s.appURL))
		return nil
	case !errors.Is(err, errUserNotFound):
		return err
	}
	gate, err := newOTPGate()
	if err != nil {
		return err
	}
	err = s.flows.Put(ctx, passkeyRegPrefix+email, &pendingPasskeyRegistration{
		otpGate: gate, DisplayName: strings.TrimSpace(in.DisplayName), Locale: locale,
	}, flowTTL)
	if err != nil {
		return err
	}
	err = s.mail.Send(ctx, codeEmail(email, locale, codeSignup, gate.Code))
	if err != nil {
		return fmt.Errorf("send signup code: %w", err)
	}
	return nil
}

func (s *Service) PasskeyRegisterVerify(ctx context.Context, in PasskeyRegisterVerifyInput) (CeremonyOutput, error) {
	email := normalizeEmail(in.Email)
	reg, err := verifyOTP[*pendingPasskeyRegistration](ctx, s, passkeyRegPrefix+email, passkeyRegPrefix+email, in.Code)
	if err != nil {
		return CeremonyOutput{}, err
	}
	user := &webauthnUser{id: uuid.NewV7(), email: email, displayName: reg.DisplayName}
	options, session, err := s.webauthn.BeginRegistration(user)
	if err != nil {
		return CeremonyOutput{}, fmt.Errorf("begin passkey registration: %w", err)
	}
	flowID := secure.NewToken()
	err = s.flows.Put(ctx, passkeyRegDonePrefix+flowID, &passkeyCeremony{
		UserID: user.id, Email: email, DisplayName: reg.DisplayName, Locale: reg.Locale, Session: session,
	}, flowTTL)
	if err != nil {
		return CeremonyOutput{}, err
	}
	return CeremonyOutput{FlowID: flowID, Options: options}, nil
}

func (s *Service) takeCeremony(ctx context.Context, key string) (*passkeyCeremony, error) {
	c, _, err := flow.Take[*passkeyCeremony](ctx, s.flows, key)
	if errors.Is(err, flow.ErrNotFound) || (err == nil && c.Session == nil) {
		return nil, ErrPasskeyFailed
	}
	return c, err
}

func (s *Service) PasskeyRegisterFinish(ctx context.Context, in CeremonyFinish, from httpx.Client) (IssuedSession, error) {
	c, err := s.takeCeremony(ctx, passkeyRegDonePrefix+in.FlowID)
	if err != nil {
		return IssuedSession{}, err
	}
	parsed, err := protocol.ParseCredentialCreationResponseBody(bytes.NewReader(in.Body))
	if err != nil {
		return IssuedSession{}, ErrPasskeyFailed
	}
	user := &webauthnUser{id: c.UserID, email: c.Email, displayName: c.DisplayName}
	credential, err := s.webauthn.CreateCredential(user, *c.Session, parsed)
	if err != nil {
		return IssuedSession{}, ErrPasskeyFailed
	}
	issued, err := s.createAccount(ctx, newAccount{Email: c.Email, EmailVerified: true, DisplayName: c.DisplayName, Locale: c.Locale},
		func(ctx context.Context, userID uuid.UUID) error {
			_, err := s.store.InsertPasskey(ctx, passkeyFrom(userID, credential, in.Name))
			return err
		}, MethodPasskey, in.Client, from)
	if errors.Is(err, errEmailTaken) {
		return IssuedSession{}, ErrPasskeyFailed
	}
	return issued, err
}

func (s *Service) PasskeyLogin(ctx context.Context) (CeremonyOutput, error) {
	options, session, err := s.webauthn.BeginDiscoverableLogin()
	if err != nil {
		return CeremonyOutput{}, fmt.Errorf("begin passkey login: %w", err)
	}
	flowID := secure.NewToken()
	err = s.flows.Put(ctx, passkeyLoginPrefix+flowID, &passkeyCeremony{Session: session}, flowTTL)
	if err != nil {
		return CeremonyOutput{}, err
	}
	return CeremonyOutput{FlowID: flowID, Options: options}, nil
}

func (s *Service) PasskeyLoginFinish(ctx context.Context, in CeremonyFinish, from httpx.Client) (IssuedSession, error) {
	c, err := s.takeCeremony(ctx, passkeyLoginPrefix+in.FlowID)
	if err != nil {
		return IssuedSession{}, err
	}
	parsed, err := protocol.ParseCredentialRequestResponseBody(bytes.NewReader(in.Body))
	if err != nil {
		return IssuedSession{}, ErrPasskeyFailed
	}
	var userID uuid.UUID
	resolve := func(_, userHandle []byte) (webauthn.User, error) {
		if len(userHandle) != 16 {
			return nil, ErrPasskeyFailed
		}
		id := uuid.UUID(userHandle)
		user, err := s.store.UserByID(ctx, id)
		if err != nil {
			return nil, err
		}
		keys, err := s.store.PasskeysByUser(ctx, id)
		if err != nil {
			return nil, err
		}
		userID = id
		return toWebauthnUser(id, user.Email, user.DisplayName, keys), nil
	}
	_, credential, err := s.webauthn.ValidatePasskeyLogin(resolve, *c.Session, parsed)
	if err != nil {
		if !errors.Is(err, errUserNotFound) && !errors.Is(err, ErrPasskeyFailed) && !isProtocolError(err) {
			return IssuedSession{}, err
		}
		return IssuedSession{}, ErrPasskeyFailed
	}
	if credential.Authenticator.CloneWarning {
		s.log.WarnContext(ctx, "passkey sign count went backwards", "user_id", userID)
		return IssuedSession{}, ErrPasskeyFailed
	}
	err = s.store.RecordPasskeyUse(ctx, credential.ID, int64(credential.Authenticator.SignCount), credential.Flags.BackupState, s.now())
	if err != nil {
		s.log.ErrorContext(ctx, "record passkey use", "error", err)
	}
	return s.openSession(ctx, userID, MethodPasskey, in.Client, from)
}

func isProtocolError(err error) bool {
	_, ok := errors.AsType[*protocol.Error](err)
	return ok
}

func (s *Service) ListPasskeys(ctx context.Context, userID uuid.UUID) ([]PasskeyItem, error) {
	keys, err := s.store.PasskeysByUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make([]PasskeyItem, len(keys))
	for i, k := range keys {
		out[i] = toPasskeyItem(k)
	}
	return out, nil
}

func (s *Service) AddPasskey(ctx context.Context, id httpx.Identity) (CeremonyOutput, error) {
	err := s.RequireRecent(id)
	if err != nil {
		return CeremonyOutput{}, err
	}
	user, err := s.store.UserByID(ctx, id.UserID)
	if err != nil {
		return CeremonyOutput{}, err
	}
	keys, err := s.store.PasskeysByUser(ctx, id.UserID)
	if err != nil {
		return CeremonyOutput{}, err
	}
	wu := toWebauthnUser(user.ID, user.Email, user.DisplayName, keys)
	exclusions := make([]protocol.CredentialDescriptor, len(wu.credentials))
	for i := range wu.credentials {
		exclusions[i] = wu.credentials[i].Descriptor()
	}
	options, session, err := s.webauthn.BeginRegistration(wu, webauthn.WithExclusions(exclusions))
	if err != nil {
		return CeremonyOutput{}, fmt.Errorf("begin passkey registration: %w", err)
	}
	flowID := secure.NewToken()
	err = s.flows.Put(ctx, passkeyAddPrefix+flowID, &passkeyCeremony{
		UserID: user.ID, Email: user.Email, DisplayName: user.DisplayName, Locale: user.Locale, Session: session,
	}, flowTTL)
	if err != nil {
		return CeremonyOutput{}, err
	}
	return CeremonyOutput{FlowID: flowID, Options: options}, nil
}

func (s *Service) AddPasskeyFinish(ctx context.Context, id httpx.Identity, in CeremonyFinish) (PasskeyItem, error) {
	err := s.RequireRecent(id)
	if err != nil {
		return PasskeyItem{}, err
	}
	c, err := s.takeCeremony(ctx, passkeyAddPrefix+in.FlowID)
	if err != nil {
		return PasskeyItem{}, err
	}
	if c.UserID != id.UserID {
		return PasskeyItem{}, ErrPasskeyFailed
	}
	parsed, err := protocol.ParseCredentialCreationResponseBody(bytes.NewReader(in.Body))
	if err != nil {
		return PasskeyItem{}, ErrPasskeyFailed
	}
	keys, err := s.store.PasskeysByUser(ctx, id.UserID)
	if err != nil {
		return PasskeyItem{}, err
	}
	credential, err := s.webauthn.CreateCredential(toWebauthnUser(c.UserID, c.Email, c.DisplayName, keys), *c.Session, parsed)
	if err != nil {
		return PasskeyItem{}, ErrPasskeyFailed
	}
	saved, err := s.store.InsertPasskey(ctx, passkeyFrom(id.UserID, credential, in.Name))
	if err != nil {
		return PasskeyItem{}, err
	}
	s.notify(ctx, noticeEmail(c.Email, c.Locale, noticePasskeyAdded, s.appURL))
	return toPasskeyItem(saved), nil
}

func (s *Service) RenamePasskey(ctx context.Context, userID, passkeyID uuid.UUID, in PasskeyRenameInput) (PasskeyItem, error) {
	p, err := s.store.RenamePasskey(ctx, userID, passkeyID, strings.TrimSpace(in.Name))
	if err != nil {
		return PasskeyItem{}, err
	}
	return toPasskeyItem(p), nil
}

func (s *Service) DeletePasskey(ctx context.Context, id httpx.Identity, passkeyID uuid.UUID) error {
	err := s.RequireRecent(id)
	if err != nil {
		return err
	}
	return s.removeMethod(ctx, id.UserID, func(ctx context.Context) error {
		return s.store.DeletePasskey(ctx, id.UserID, passkeyID)
	})
}

func signCount(n int64) uint32 {
	return uint32(min(max(n, 0), math.MaxUint32))
}
