package auth

import (
	"time"
	"uuid"
)

const (
	SessionTTL           = 30 * 24 * time.Hour
	SessionMaxLifetime   = 180 * 24 * time.Hour
	sessionTouchInterval = 12 * time.Hour
	maxSessionsPerUser   = 10
	RecentSignInWindow   = 10 * time.Minute

	flowTTL           = 10 * time.Minute
	minPasswordLength = 10
	maxPasswordLength = 128
	maxDisplayName    = 100
	maxPasskeyName    = 64

	maxOTPAttempts  = 3
	otpCooldown     = 60 * time.Second
	otpBudgetWindow = time.Hour
	maxOTPFailures  = 10
	maxOTPSends     = 5

	maxLoginFailures   = 5
	loginFailureWindow = 15 * time.Minute
	loginLockout       = 15 * time.Minute
)

type Method string

const (
	MethodPassword Method = "password"
	MethodPasskey  Method = "passkey"
	MethodGoogle   Method = "google"
)

type Client string

const (
	ClientWeb    Client = "web"
	ClientNative Client = "native"
)

func parseClient(raw string) Client {
	if raw == string(ClientNative) {
		return ClientNative
	}
	return ClientWeb
}

type User struct {
	ID            uuid.UUID
	Email         string
	EmailVerified bool
	DisplayName   string
	Locale        string
}

type newAccount struct {
	Email         string
	EmailVerified bool
	DisplayName   string
	AvatarURL     *string
	Locale        string
}

type Session struct {
	ID         uuid.UUID
	UserID     uuid.UUID
	Method     Method
	Client     Client
	IPAddress  string
	UserAgent  string
	CreatedAt  time.Time
	LastSeenAt time.Time
	ExpiresAt  time.Time
}

type IssuedSession struct {
	Token     string
	Client    Client
	ExpiresAt time.Time
}

type Passkey struct {
	ID              uuid.UUID
	UserID          uuid.UUID
	CredentialID    []byte
	PublicKey       []byte
	AttestationType string
	AAGUID          []byte
	SignCount       int64
	BackupEligible  bool
	BackupState     bool
	Transports      []string
	Name            string
	CreatedAt       time.Time
	LastUsedAt      *time.Time
}

type ExternalProfile struct {
	Subject       string
	Email         string
	EmailVerified bool
	Name          string
	AvatarURL     string
}

type SignInMethods struct {
	Password  bool
	Passkeys  int
	Providers []string
}

func (m SignInMethods) count() int {
	n := m.Passkeys + len(m.Providers)
	if m.Password {
		n++
	}
	return n
}
