package auth

import (
	"aorta/internal/platform/database"
	"context"
	"errors"
	"fmt"
	"uuid"

	"github.com/jackc/pgx/v5"
)

func (r *Store) PasswordHash(ctx context.Context, userID uuid.UUID) (string, bool, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var hash string
	err := r.db.Q(ctx).QueryRow(ctx, `SELECT hash FROM password_credentials WHERE user_id = $1`, userID).Scan(&hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("read password: %w", err)
	}
	return hash, true, nil
}

func (r *Store) SetPassword(ctx context.Context, userID uuid.UUID, hash string) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`INSERT INTO password_credentials (user_id, hash) VALUES ($1, $2)
		 ON CONFLICT (user_id) DO UPDATE SET hash = EXCLUDED.hash`, userID, hash)
	if err != nil {
		return fmt.Errorf("set password: %w", err)
	}
	return nil
}
