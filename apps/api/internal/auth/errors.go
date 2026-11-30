package auth

import (
	"aorta/internal/platform/httpx"
	"errors"
)

var (
	ErrInvalidCredentials = httpx.Unauthorized("invalid_credentials", "Incorrect email or password")
	ErrInvalidCode        = httpx.Invalid("invalid_code", "This code is invalid or has expired")
	ErrPasswordTooWeak    = httpx.Invalid("weak_password", "Use 10 to 128 characters, different from your email")
	ErrTooManyAttempts    = httpx.TooMany("too_many_attempts", "Too many attempts, try again in a few minutes")
	ErrReauthRequired     = httpx.Forbidden("reauth_required", "Sign in again to continue")
	ErrLastMethod         = httpx.Conflict("last_method", "Keep at least one way to sign in")
	ErrPasskeyFailed      = httpx.Invalid("passkey_failed", "The passkey could not be verified")
	ErrPasskeyNotFound    = httpx.NotFound("passkey_not_found", "Passkey not found")
	ErrSessionNotFound    = httpx.NotFound("session_not_found", "Session not found")
	ErrUnknownProvider    = httpx.NotFound("unknown_provider", "Unknown sign-in provider")
	ErrProviderNotLinked  = httpx.NotFound("provider_not_linked", "This provider is not linked to your account")
	ErrWrongPassword      = httpx.Invalid("wrong_password", "Current password is incorrect")

	errUserNotFound     = errors.New("user not found")
	errEmailTaken       = errors.New("email already registered")
	errIdentityNotFound = errors.New("identity not found")
	errIdentityTaken    = errors.New("identity linked to another account")
	errNoSession        = errors.New("session not found or expired")
)

type OAuthError string

const (
	OAuthDenied          OAuthError = "denied"
	OAuthInvalidState    OAuthError = "invalid_state"
	OAuthFailed          OAuthError = "provider_failed"
	OAuthEmailUnverified OAuthError = "email_unverified"
	OAuthAccountExists   OAuthError = "account_exists"
	OAuthAlreadyLinked   OAuthError = "already_linked"
)

func (e OAuthError) Error() string { return "oauth: " + string(e) }
