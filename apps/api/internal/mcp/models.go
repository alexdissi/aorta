package mcp

import (
	"time"
	"uuid"
)

const (
	scopeRead       = "aorta.read"
	requestTTL      = 10 * time.Minute
	codeTTL         = 5 * time.Minute
	accessTTL       = time.Hour
	refreshTTL      = 60 * 24 * time.Hour
	maxRedirectURIs = 10
	maxURILen       = 2000
	maxStateLen     = 500
	maxClientName   = 100
	touchThrottle   = 10 * time.Minute

	kindCode    = "code"
	kindAccess  = "access"
	kindRefresh = "refresh"
)

var verifiedHosts = []string{"claude.ai", "claude.com", "chatgpt.com", "www.chatgpt.com", "openai.com"}

type Client struct {
	ID           string
	Name         string
	RedirectURIs []string
}

type authRequest struct {
	ClientID      string
	ClientName    string
	RedirectURI   string
	State         string
	CodeChallenge string
	ExpiresAt     time.Time
}

type token struct {
	GrantID       uuid.UUID
	RedirectURI   string
	CodeChallenge string
	ClientID      string
	UserID        uuid.UUID
	LastUsedAt    *time.Time
}

type Identity struct {
	GrantID uuid.UUID
	UserID  uuid.UUID
}

type Connection struct {
	ID         uuid.UUID
	ClientName string
	CreatedAt  time.Time
	LastUsedAt *time.Time
}
