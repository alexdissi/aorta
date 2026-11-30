package connections

import (
	"time"
	"uuid"
)

type Status string

const (
	StatusActive  Status = "active"
	StatusError   Status = "error"
	StatusRevoked Status = "revoked"
)

type Connection struct {
	ID                uuid.UUID
	UserID            uuid.UUID
	Provider          string
	Status            Status
	ExternalAccountID *string
	Scopes            []string
	ConnectedAt       time.Time
	LastSyncedAt      *time.Time
	LastError         *string
}

type Grant struct {
	AccessToken       string
	RefreshToken      string
	ExpiresAt         *time.Time
	Scopes            []string
	ExternalAccountID string
}

type revokedSecret struct {
	Provider     string
	AccessToken  string
	RefreshToken *string
}
