package connections

import (
	"aorta/internal/platform/httpx"
	"errors"
)

var (
	ErrUnknownProvider    = httpx.NotFound("unknown_provider", "Unknown health data provider")
	ErrConnectionNotFound = httpx.NotFound("connection_not_found", "Connection not found")

	errNoLiveConnection = errors.New("no live connection")
)

type ConnectError string

const (
	ConnectDenied       ConnectError = "denied"
	ConnectInvalidState ConnectError = "invalid_state"
	ConnectFailed       ConnectError = "provider_failed"
)

func (e ConnectError) Error() string { return "connect: " + string(e) }
