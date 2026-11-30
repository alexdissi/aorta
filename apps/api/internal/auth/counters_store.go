package auth

import (
	"aorta/internal/platform/database"
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

const (
	otpCounterPrefix   = "otp:"
	loginCounterPrefix = "login:"
)

func (r *Store) ReserveOTPSend(ctx context.Context, scope string) (bool, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	now := r.now()
	var count int
	err := r.db.Q(ctx).QueryRow(ctx,
		`INSERT INTO auth_counters AS c (key, count, failures, last_at, expires_at)
		 VALUES ($1, 1, 0, $2, $3)
		 ON CONFLICT (key) DO UPDATE SET
		   count      = CASE WHEN c.expires_at <= $2 THEN 1 ELSE c.count + 1 END,
		   failures   = CASE WHEN c.expires_at <= $2 THEN 0 ELSE c.failures END,
		   expires_at = CASE WHEN c.expires_at <= $2 THEN $3 ELSE c.expires_at END,
		   last_at    = $2
		 WHERE c.expires_at <= $2
		    OR (c.failures < $4 AND c.count < $5 AND (c.last_at IS NULL OR c.last_at <= $6))
		 RETURNING count`,
		otpCounterPrefix+scope, now, now.Add(otpBudgetWindow), maxOTPFailures, maxOTPSends, now.Add(-otpCooldown),
	).Scan(&count)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("reserve code send: %w", err)
	}
	return true, nil
}

func (r *Store) OTPFailures(ctx context.Context, scope string) (int, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var failures int
	err := r.db.Q(ctx).QueryRow(ctx,
		`SELECT COALESCE(max(failures), 0) FROM auth_counters WHERE key = $1 AND expires_at > $2`,
		otpCounterPrefix+scope, r.now()).Scan(&failures)
	if err != nil {
		return 0, fmt.Errorf("read code failures: %w", err)
	}
	return failures, nil
}

func (r *Store) AddOTPFailure(ctx context.Context, scope string) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	now := r.now()
	_, err := r.db.Q(ctx).Exec(ctx,
		`INSERT INTO auth_counters AS c (key, count, failures, expires_at) VALUES ($1, 0, 1, $3)
		 ON CONFLICT (key) DO UPDATE SET
		   failures   = CASE WHEN c.expires_at <= $2 THEN 1 ELSE c.failures + 1 END,
		   count      = CASE WHEN c.expires_at <= $2 THEN 0 ELSE c.count END,
		   expires_at = CASE WHEN c.expires_at <= $2 THEN $3 ELSE c.expires_at END`,
		otpCounterPrefix+scope, now, now.Add(otpBudgetWindow))
	if err != nil {
		return fmt.Errorf("add code failure: %w", err)
	}
	return nil
}

func (r *Store) ReserveLogin(ctx context.Context, key string) (bool, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	now := r.now()
	var count int
	err := r.db.Q(ctx).QueryRow(ctx,
		`INSERT INTO auth_counters AS c (key, count, expires_at) VALUES ($1, 1, $3)
		 ON CONFLICT (key) DO UPDATE SET
		   count        = CASE WHEN c.expires_at <= $2 THEN 1 ELSE c.count + 1 END,
		   locked_until = CASE WHEN c.expires_at <= $2 THEN NULL
		                       WHEN c.count + 1 >= $4 THEN $5 ELSE c.locked_until END,
		   expires_at   = CASE WHEN c.expires_at <= $2 THEN $3
		                       WHEN c.count + 1 >= $4 THEN $5 ELSE c.expires_at END
		 WHERE c.expires_at <= $2 OR c.locked_until IS NULL OR c.locked_until <= $2
		 RETURNING count`,
		loginCounterPrefix+key, now, now.Add(loginFailureWindow), maxLoginFailures, now.Add(loginLockout),
	).Scan(&count)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("reserve login attempt: %w", err)
	}
	return true, nil
}

func (r *Store) ResetLogin(ctx context.Context, key string) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx, `DELETE FROM auth_counters WHERE key = $1`, loginCounterPrefix+key)
	if err != nil {
		return fmt.Errorf("reset login attempts: %w", err)
	}
	return nil
}

func (r *Store) ForgetEmail(ctx context.Context, email string) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`DELETE FROM auth_counters WHERE right(key, length($1::text) + 1) = ':' || $1::text`, email)
	if err != nil {
		return fmt.Errorf("forget auth counters: %w", err)
	}
	return nil
}

func (r *Store) DeleteExpiredCounters(ctx context.Context) (int64, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	tag, err := r.db.Q(ctx).Exec(ctx,
		`DELETE FROM auth_counters WHERE key IN (SELECT key FROM auth_counters WHERE expires_at <= $1 LIMIT 1000)`, r.now())
	if err != nil {
		return 0, fmt.Errorf("delete expired counters: %w", err)
	}
	return tag.RowsAffected(), nil
}
