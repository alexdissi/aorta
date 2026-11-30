package auth

import (
	"aorta/internal/platform/database"
	"context"
	"errors"
	"fmt"
	"time"
	"uuid"

	"github.com/jackc/pgx/v5"
)

func (r *Store) InsertSession(ctx context.Context, s Session, tokenHash []byte) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`INSERT INTO sessions (user_id, token_hash, method, client, ip_address, user_agent, created_at, last_seen_at, expires_at)
		 VALUES ($1, $2, $3, $4, NULLIF($5, '')::inet, $6, $7, $7, $8)`,
		s.UserID, tokenHash, s.Method, s.Client, s.IPAddress, s.UserAgent, s.CreatedAt, s.ExpiresAt)
	if err != nil {
		return fmt.Errorf("insert session: %w", err)
	}
	return nil
}

func (r *Store) PruneSessions(ctx context.Context, userID uuid.UUID, keep int) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`DELETE FROM sessions WHERE id IN (
		   SELECT id FROM sessions WHERE user_id = $1 ORDER BY created_at DESC OFFSET $2
		 )`, userID, keep)
	if err != nil {
		return fmt.Errorf("prune sessions: %w", err)
	}
	return nil
}

func (r *Store) SessionByHash(ctx context.Context, tokenHash []byte) (Session, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var s Session
	err := r.db.Q(ctx).QueryRow(ctx,
		`SELECT id, user_id, created_at, last_seen_at, expires_at FROM sessions
		 WHERE token_hash = $1 AND expires_at > $2`,
		tokenHash, r.now()).Scan(&s.ID, &s.UserID, &s.CreatedAt, &s.LastSeenAt, &s.ExpiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Session{}, errNoSession
	}
	if err != nil {
		return Session{}, fmt.Errorf("find session: %w", err)
	}
	return s, nil
}

func (r *Store) TouchSession(ctx context.Context, id uuid.UUID, seenAt, expiresAt time.Time) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx, `UPDATE sessions SET last_seen_at = $2, expires_at = $3 WHERE id = $1`, id, seenAt, expiresAt)
	if err != nil {
		return fmt.Errorf("touch session: %w", err)
	}
	return nil
}

func (r *Store) ListSessions(ctx context.Context, userID uuid.UUID) ([]Session, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	rows, err := r.db.Q(ctx).Query(ctx,
		`SELECT id, user_id, method, client, COALESCE(host(ip_address), ''), user_agent, created_at, last_seen_at, expires_at
		 FROM sessions WHERE user_id = $1 AND expires_at > $2 ORDER BY last_seen_at DESC`,
		userID, r.now())
	if err != nil {
		return nil, fmt.Errorf("list sessions: %w", err)
	}
	out, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Session, error) {
		var s Session
		err := row.Scan(&s.ID, &s.UserID, &s.Method, &s.Client, &s.IPAddress, &s.UserAgent, &s.CreatedAt, &s.LastSeenAt, &s.ExpiresAt)
		return s, err
	})
	if err != nil {
		return nil, fmt.Errorf("scan sessions: %w", err)
	}
	return out, nil
}

func (r *Store) DeleteSession(ctx context.Context, userID, id uuid.UUID) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	tag, err := r.db.Q(ctx).Exec(ctx, `DELETE FROM sessions WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return fmt.Errorf("delete session: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrSessionNotFound
	}
	return nil
}

func (r *Store) DeleteSessionByHash(ctx context.Context, tokenHash []byte) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx, `DELETE FROM sessions WHERE token_hash = $1`, tokenHash)
	if err != nil {
		return fmt.Errorf("delete session: %w", err)
	}
	return nil
}

func (r *Store) DeleteUserSessions(ctx context.Context, userID, except uuid.UUID) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx, `DELETE FROM sessions WHERE user_id = $1 AND id <> $2`, userID, except)
	if err != nil {
		return fmt.Errorf("delete user sessions: %w", err)
	}
	return nil
}

func (r *Store) DeleteExpiredSessions(ctx context.Context) (int64, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	tag, err := r.db.Q(ctx).Exec(ctx,
		`DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE expires_at <= $1 LIMIT 1000)`, r.now())
	if err != nil {
		return 0, fmt.Errorf("delete expired sessions: %w", err)
	}
	return tag.RowsAffected(), nil
}
