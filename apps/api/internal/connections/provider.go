package connections

import "context"

type Provider interface {
	ID() string
	Name() string
	AuthURL(state, verifier string) string
	Exchange(ctx context.Context, code, verifier string) (Grant, error)
	Revoke(ctx context.Context, token string) error
}
