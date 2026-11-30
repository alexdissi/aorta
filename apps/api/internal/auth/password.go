package auth

import (
	"aorta/internal/platform/httpx"
	"aorta/internal/platform/secure"
	"context"
	"errors"
	"fmt"
	"strings"
	"uuid"
)

const (
	passwordRegPrefix   = "pwreg:"
	passwordResetPrefix = "pwreset:"
)

type pendingPasswordRegistration struct {
	otpGate
	DisplayName  string `json:"display_name"`
	Locale       string `json:"locale"`
	PasswordHash string `json:"password_hash"`
}

type pendingPasswordReset struct {
	otpGate
	UserID uuid.UUID `json:"user_id"`
}

func validatePassword(plain, email string) error {
	trimmed := strings.TrimSpace(plain)
	n := len([]rune(plain))
	if n < minPasswordLength || n > maxPasswordLength || trimmed == "" || strings.EqualFold(trimmed, email) {
		return ErrPasswordTooWeak
	}
	return nil
}

func localeOr(locale string) string {
	if locale == "en" {
		return "en"
	}
	return "fr"
}

func (s *Service) PasswordRegister(ctx context.Context, in PasswordRegisterInput) (FlowOutput, error) {
	email := normalizeEmail(in.Email)
	err := validatePassword(in.Password, email)
	if err != nil {
		return FlowOutput{}, err
	}
	flowID := secure.NewToken()
	reserved, err := s.store.ReserveOTPSend(ctx, passwordRegPrefix+email)
	if err != nil {
		return FlowOutput{}, err
	}
	if !reserved {
		return FlowOutput{}, ErrTooManyAttempts
	}
	_, err = s.store.UserByEmail(ctx, email)
	switch {
	case err == nil:
		secure.EqualizePasswordTiming()
		s.notify(ctx, accountExistsEmail(email, localeOr(in.Locale), s.appURL))
		return FlowOutput{FlowID: flowID}, nil
	case !errors.Is(err, errUserNotFound):
		return FlowOutput{}, err
	}
	hash, err := secure.HashPassword(in.Password)
	if err != nil {
		return FlowOutput{}, fmt.Errorf("hash password: %w", err)
	}
	gate, err := newOTPGate()
	if err != nil {
		return FlowOutput{}, err
	}
	locale := localeOr(in.Locale)
	err = s.flows.Put(ctx, passwordRegPrefix+flowID+":"+email, &pendingPasswordRegistration{
		otpGate:      gate,
		DisplayName:  strings.TrimSpace(in.DisplayName),
		Locale:       locale,
		PasswordHash: hash,
	}, flowTTL)
	if err != nil {
		return FlowOutput{}, err
	}
	err = s.mail.Send(ctx, codeEmail(email, locale, codeSignup, gate.Code))
	if err != nil {
		return FlowOutput{}, fmt.Errorf("send signup code: %w", err)
	}
	return FlowOutput{FlowID: flowID}, nil
}

func (s *Service) PasswordRegisterVerify(ctx context.Context, in PasswordRegisterVerifyInput, from httpx.Client) (IssuedSession, error) {
	email := normalizeEmail(in.Email)
	reg, err := verifyOTP[*pendingPasswordRegistration](ctx, s, passwordRegPrefix+in.FlowID+":"+email, passwordRegPrefix+email, in.Code)
	if err != nil {
		return IssuedSession{}, err
	}
	issued, err := s.createAccount(ctx, newAccount{Email: email, EmailVerified: true, DisplayName: reg.DisplayName, Locale: reg.Locale},
		func(ctx context.Context, userID uuid.UUID) error {
			return s.store.SetPassword(ctx, userID, reg.PasswordHash)
		},
		MethodPassword, parseClient(in.Client), from)
	if errors.Is(err, errEmailTaken) {
		return IssuedSession{}, ErrInvalidCode
	}
	return issued, err
}

func (s *Service) PasswordLogin(ctx context.Context, in PasswordLoginInput, from httpx.Client) (IssuedSession, error) {
	email := normalizeEmail(in.Email)
	allowed, err := s.store.ReserveLogin(ctx, email)
	if err != nil {
		return IssuedSession{}, err
	}
	if !allowed {
		return IssuedSession{}, ErrTooManyAttempts
	}
	user, err := s.store.UserByEmail(ctx, email)
	if errors.Is(err, errUserNotFound) {
		secure.EqualizePasswordTiming()
		return IssuedSession{}, ErrInvalidCredentials
	}
	if err != nil {
		return IssuedSession{}, err
	}
	hash, ok, err := s.store.PasswordHash(ctx, user.ID)
	if err != nil {
		return IssuedSession{}, err
	}
	if !ok {
		secure.EqualizePasswordTiming()
		return IssuedSession{}, ErrInvalidCredentials
	}
	match, err := secure.VerifyPassword(in.Password, hash)
	if err != nil {
		return IssuedSession{}, fmt.Errorf("verify password: %w", err)
	}
	if !match {
		return IssuedSession{}, ErrInvalidCredentials
	}
	err = s.store.ResetLogin(ctx, email)
	if err != nil {
		s.log.ErrorContext(ctx, "reset login attempts", "error", err)
	}
	if secure.NeedsRehash(hash) {
		s.rehash(ctx, user.ID, in.Password)
	}
	return s.openSession(ctx, user.ID, MethodPassword, parseClient(in.Client), from)
}

func (s *Service) PasswordForgot(ctx context.Context, in PasswordForgotInput) error {
	email := normalizeEmail(in.Email)
	reserved, err := s.store.ReserveOTPSend(ctx, passwordResetPrefix+email)
	if err != nil {
		return err
	}
	if !reserved {
		return nil
	}
	user, err := s.store.UserByEmail(ctx, email)
	if errors.Is(err, errUserNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	gate, err := newOTPGate()
	if err != nil {
		return err
	}
	err = s.flows.Put(ctx, passwordResetPrefix+email, &pendingPasswordReset{otpGate: gate, UserID: user.ID}, flowTTL)
	if err != nil {
		return err
	}
	err = s.mail.Send(ctx, codeEmail(email, user.Locale, codeReset, gate.Code))
	if err != nil {
		return fmt.Errorf("send reset code: %w", err)
	}
	return nil
}

func (s *Service) PasswordReset(ctx context.Context, in PasswordResetInput, from httpx.Client) (IssuedSession, error) {
	email := normalizeEmail(in.Email)
	err := validatePassword(in.Password, email)
	if err != nil {
		return IssuedSession{}, err
	}
	reset, err := verifyOTP[*pendingPasswordReset](ctx, s, passwordResetPrefix+email, passwordResetPrefix+email, in.Code)
	if err != nil {
		return IssuedSession{}, err
	}
	hash, err := secure.HashPassword(in.Password)
	if err != nil {
		return IssuedSession{}, fmt.Errorf("hash password: %w", err)
	}
	var issued IssuedSession
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		err := s.store.SetPassword(ctx, reset.UserID, hash)
		if err != nil {
			return err
		}
		err = s.store.DeleteUserSessions(ctx, reset.UserID, uuid.Nil())
		if err != nil {
			return err
		}
		issued, err = s.openSession(ctx, reset.UserID, MethodPassword, parseClient(in.Client), from)
		return err
	})
	if err != nil {
		return IssuedSession{}, err
	}
	err = s.store.ResetLogin(ctx, email)
	if err != nil {
		s.log.ErrorContext(ctx, "reset login attempts", "error", err)
	}
	return issued, nil
}

func (s *Service) PasswordChange(ctx context.Context, id httpx.Identity, in PasswordChangeInput) error {
	user, err := s.store.UserByID(ctx, id.UserID)
	if err != nil {
		return err
	}
	err = validatePassword(in.NewPassword, user.Email)
	if err != nil {
		return err
	}
	current, hasPassword, err := s.store.PasswordHash(ctx, id.UserID)
	if err != nil {
		return err
	}
	if hasPassword {
		allowed, err := s.store.ReserveLogin(ctx, "pwchange:"+user.Email)
		if err != nil {
			return err
		}
		if !allowed {
			return ErrTooManyAttempts
		}
		match, err := secure.VerifyPassword(in.CurrentPassword, current)
		if err != nil {
			return fmt.Errorf("verify password: %w", err)
		}
		if !match {
			return ErrWrongPassword
		}
	} else {
		err = s.RequireRecent(id)
		if err != nil {
			return err
		}
	}
	hash, err := secure.HashPassword(in.NewPassword)
	if err != nil {
		return fmt.Errorf("hash password: %w", err)
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		err := s.store.SetPassword(ctx, id.UserID, hash)
		if err != nil {
			return err
		}
		return s.store.DeleteUserSessions(ctx, id.UserID, id.SessionID)
	})
	if err != nil {
		return err
	}
	s.notify(ctx, noticeEmail(user.Email, user.Locale, noticePasswordChanged, s.appURL))
	return nil
}

func (s *Service) rehash(ctx context.Context, userID uuid.UUID, plain string) {
	hash, err := secure.HashPassword(plain)
	if err == nil {
		err = s.store.SetPassword(ctx, userID, hash)
	}
	if err != nil {
		s.log.ErrorContext(ctx, "upgrade password hash", "error", err)
	}
}
