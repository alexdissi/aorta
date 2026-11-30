package auth

import (
	"aorta/internal/platform/database"
	"context"
	"errors"
	"fmt"
	"uuid"

	"github.com/jackc/pgx/v5"
)

func (r *Store) UserIDByIdentity(ctx context.Context, provider, subject string) (uuid.UUID, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var id uuid.UUID
	err := r.db.Q(ctx).QueryRow(ctx,
		`SELECT user_id FROM user_identities WHERE provider = $1 AND subject = $2`, provider, subject).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil(), errIdentityNotFound
	}
	if err != nil {
		return uuid.Nil(), fmt.Errorf("find identity: %w", err)
	}
	return id, nil
}

func (r *Store) InsertIdentity(ctx context.Context, userID uuid.UUID, provider string, p ExternalProfile) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`INSERT INTO user_identities (user_id, provider, subject, email) VALUES ($1, $2, $3, $4)`,
		userID, provider, p.Subject, normalizeEmail(p.Email))
	if database.IsUniqueViolation(err, "") {
		return errIdentityTaken
	}
	if err != nil {
		return fmt.Errorf("insert identity: %w", err)
	}
	return nil
}

func (r *Store) TouchIdentity(ctx context.Context, provider, subject, email string) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`UPDATE user_identities SET last_used_at = $3, email = $4 WHERE provider = $1 AND subject = $2`,
		provider, subject, r.now(), normalizeEmail(email))
	if err != nil {
		return fmt.Errorf("touch identity: %w", err)
	}
	return nil
}

func (r *Store) DeleteIdentity(ctx context.Context, userID uuid.UUID, provider string) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	tag, err := r.db.Q(ctx).Exec(ctx, `DELETE FROM user_identities WHERE user_id = $1 AND provider = $2`, userID, provider)
	if err != nil {
		return fmt.Errorf("delete identity: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrProviderNotLinked
	}
	return nil
}
