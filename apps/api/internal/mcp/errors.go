package mcp

import (
	"aorta/internal/platform/httpx"
	"errors"
)

var (
	ErrRequestNotFound    = httpx.NotFound("mcp_request_not_found", "This connection request expired. Start again from your AI app.")
	ErrConnectionNotFound = httpx.NotFound("mcp_connection_not_found", "Connection not found")

	errInvalidClient   = errors.New("invalid_client")
	errInvalidRedirect = errors.New("invalid redirect_uri")
	errInvalidGrant    = errors.New("invalid_grant")
	errInvalidToken    = errors.New("invalid_token")
)
