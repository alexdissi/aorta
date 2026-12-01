package connections

import (
	"aorta/internal/platform/httpx"
	"errors"
)

var (
	ErrUnknownProvider    = httpx.NotFound("unknown_provider", "Unknown health data provider")
	ErrConnectionNotFound = httpx.NotFound("connection_not_found", "Connection not found")
	ErrSyncRunning        = httpx.Conflict("sync_running", "A sync is already running for this source")
	ErrReauthRequired     = httpx.Conflict("reauth_required", "Reconnect this source to keep syncing")

	errNoConnection = errors.New("no connection")
	ErrScopeMissing = errors.New("permission not granted")
	ErrNoRoute      = errors.New("no route recorded")
	ErrRateLimited  = errors.New("provider rate limit reached")
)

type ConnectError string

const (
	ConnectDenied       ConnectError = "denied"
	ConnectInvalidState ConnectError = "invalid_state"
	ConnectFailed       ConnectError = "provider_failed"
)

func (e ConnectError) Error() string { return "connect: " + string(e) }
