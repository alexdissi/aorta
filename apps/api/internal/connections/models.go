package connections

import (
	"time"
	"uuid"
)

type Status string

const (
	StatusActive         Status = "active"
	StatusReauthRequired Status = "reauth_required"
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
	LastAttemptAt     *time.Time
	SyncStartedAt     *time.Time
	BackfilledAt      *time.Time
	LastError         *string
}

type Grant struct {
	AccessToken       string
	RefreshToken      string
	ExpiresAt         *time.Time
	Scopes            []string
	ExternalAccountID string
}

type Claim struct {
	ConnectionID uuid.UUID
	UserID       uuid.UUID
	Provider     string
	Backfilled   bool
}

type sealedSecret struct {
	AccessToken  string
	RefreshToken *string
	ExpiresAt    *time.Time
}

type revokedSecret struct {
	Provider     string
	AccessToken  *string
	RefreshToken *string
}
