package connections

import (
	"context"
	"errors"
)

var ErrGrantRevoked = errors.New("health provider grant revoked")

type Provider interface {
	ID() string
	Name() string
	AuthURL(state, verifier string) string
	Exchange(ctx context.Context, code, verifier string) (Grant, error)
	Refresh(ctx context.Context, refreshToken string) (Grant, error)
	Revoke(ctx context.Context, token string) error
}
