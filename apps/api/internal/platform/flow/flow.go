package flow

import (
	"aorta/internal/platform/database"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

var ErrNotFound = errors.New("flow not found or expired")

type Store struct {
	db  *database.DB
	now func() time.Time
}

func NewStore(db *database.DB, now func() time.Time) *Store {
	return &Store{db: db, now: now}
}

func (s *Store) Put(ctx context.Context, key string, payload any, ttl time.Duration) error {
	raw, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("encode flow: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err = s.db.Q(ctx).Exec(ctx,
		`INSERT INTO pending_flows (key, payload, expires_at) VALUES ($1, $2, $3)
		 ON CONFLICT (key) DO UPDATE SET payload = EXCLUDED.payload, expires_at = EXCLUDED.expires_at`,
		key, raw, s.now().Add(ttl))
	if err != nil {
		return fmt.Errorf("put flow: %w", err)
	}
	return nil
}

func (s *Store) Restore(ctx context.Context, key string, payload any, expiresAt time.Time) error {
	raw, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("encode flow: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err = s.db.Q(ctx).Exec(ctx,
		`INSERT INTO pending_flows (key, payload, expires_at) VALUES ($1, $2, $3) ON CONFLICT (key) DO NOTHING`,
		key, raw, expiresAt)
	if err != nil {
		return fmt.Errorf("restore flow: %w", err)
	}
	return nil
}

func Take[T any](ctx context.Context, s *Store, key string) (T, time.Time, error) {
	var out T
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var raw []byte
	var expiresAt time.Time
	err := s.db.Q(ctx).QueryRow(ctx,
		`DELETE FROM pending_flows WHERE key = $1 AND expires_at > $2 RETURNING payload, expires_at`,
		key, s.now()).Scan(&raw, &expiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, time.Time{}, ErrNotFound
	}
	if err != nil {
		return out, time.Time{}, fmt.Errorf("take flow: %w", err)
	}
	err = json.Unmarshal(raw, &out)
	if err != nil {
		return out, time.Time{}, fmt.Errorf("decode flow: %w", err)
	}
	return out, expiresAt, nil
}

func (s *Store) DeleteExpired(ctx context.Context) (int64, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	tag, err := s.db.Q(ctx).Exec(ctx,
		`DELETE FROM pending_flows WHERE key = ANY(ARRAY(SELECT key FROM pending_flows WHERE expires_at <= $1 LIMIT 1000))`, s.now())
	if err != nil {
		return 0, fmt.Errorf("delete expired flows: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (s *Store) DeleteKeysEndingWith(ctx context.Context, suffix string) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := s.db.Q(ctx).Exec(ctx,
		`DELETE FROM pending_flows WHERE right(key, length($1::text)) = $1::text`, suffix)
	if err != nil {
		return fmt.Errorf("delete flows: %w", err)
	}
	return nil
}
