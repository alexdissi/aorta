package connections

import (
	"time"
	"uuid"
)

type ConnectionOutput struct {
	ID           uuid.UUID  `json:"id"`
	Provider     string     `json:"provider"`
	Status       Status     `json:"status"`
	Scopes       []string   `json:"scopes"`
	ConnectedAt  time.Time  `json:"connected_at"`
	LastSyncedAt *time.Time `json:"last_synced_at"`
	LastError    *string    `json:"last_error"`
	Syncing      bool       `json:"syncing"`
	Backfilled   bool       `json:"backfilled"`
}

func toOutput(c Connection) ConnectionOutput {
	return ConnectionOutput{
		ID: c.ID, Provider: c.Provider, Status: c.Status, Scopes: c.Scopes, ConnectedAt: c.ConnectedAt,
		LastSyncedAt: c.LastSyncedAt, LastError: c.LastError, Syncing: c.SyncStartedAt != nil, Backfilled: c.BackfilledAt != nil,
	}
}

type ProviderOutput struct {
	ID         string            `json:"id"`
	Name       string            `json:"name"`
	Connection *ConnectionOutput `json:"connection"`
}
