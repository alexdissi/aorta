package auth

import (
	"aorta/internal/platform/flow"
	"context"
	"crypto/rand"
	"crypto/subtle"
	"errors"
	"fmt"
	"math/big"
)

type otpGate struct {
	Code     string `json:"code"`
	Attempts int    `json:"attempts"`
}

func (g *otpGate) gate() *otpGate { return g }

type otpFlow interface{ gate() *otpGate }

func newOTPGate() (otpGate, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return otpGate{}, fmt.Errorf("generate code: %w", err)
	}
	return otpGate{Code: fmt.Sprintf("%06d", n.Int64())}, nil
}

func verifyOTP[T otpFlow](ctx context.Context, s *Service, flowKey, scope, submitted string) (T, error) {
	var zero T
	failures, err := s.store.OTPFailures(ctx, scope)
	if err != nil {
		return zero, err
	}
	if failures >= maxOTPFailures {
		return zero, ErrTooManyAttempts
	}
	pending, expiresAt, err := flow.Take[T](ctx, s.flows, flowKey)
	if errors.Is(err, flow.ErrNotFound) {
		return zero, ErrInvalidCode
	}
	if err != nil {
		return zero, err
	}
	g := pending.gate()
	if subtle.ConstantTimeCompare([]byte(g.Code), []byte(submitted)) == 1 {
		return pending, nil
	}
	g.Attempts++
	err = s.store.AddOTPFailure(ctx, scope)
	if err != nil {
		return zero, err
	}
	if g.Attempts < maxOTPAttempts {
		err = s.flows.Restore(ctx, flowKey, pending, expiresAt)
		if err != nil {
			return zero, err
		}
	}
	return zero, ErrInvalidCode
}
