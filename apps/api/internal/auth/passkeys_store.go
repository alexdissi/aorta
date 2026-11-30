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

func (r *Store) InsertPasskey(ctx context.Context, p Passkey) (Passkey, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	err := r.db.Q(ctx).QueryRow(ctx,
		`INSERT INTO passkeys (user_id, credential_id, public_key, attestation_type, aaguid, sign_count, backup_eligible, backup_state, transports, name)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id, created_at`,
		p.UserID, p.CredentialID, p.PublicKey, p.AttestationType, p.AAGUID, p.SignCount, p.BackupEligible, p.BackupState, p.Transports, p.Name,
	).Scan(&p.ID, &p.CreatedAt)
	if err != nil {
		return Passkey{}, fmt.Errorf("insert passkey: %w", err)
	}
	return p, nil
}

func (r *Store) PasskeysByUser(ctx context.Context, userID uuid.UUID) ([]Passkey, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	rows, err := r.db.Q(ctx).Query(ctx,
		`SELECT id, user_id, credential_id, public_key, attestation_type, aaguid, sign_count, backup_eligible, backup_state, transports, name, created_at, last_used_at
		 FROM passkeys WHERE user_id = $1 ORDER BY created_at`, userID)
	if err != nil {
		return nil, fmt.Errorf("list passkeys: %w", err)
	}
	out, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Passkey, error) {
		var p Passkey
		err := row.Scan(&p.ID, &p.UserID, &p.CredentialID, &p.PublicKey, &p.AttestationType, &p.AAGUID, &p.SignCount,
			&p.BackupEligible, &p.BackupState, &p.Transports, &p.Name, &p.CreatedAt, &p.LastUsedAt)
		return p, err
	})
	if err != nil {
		return nil, fmt.Errorf("scan passkeys: %w", err)
	}
	return out, nil
}

func (r *Store) RecordPasskeyUse(ctx context.Context, credentialID []byte, signCount int64, backupState bool, at time.Time) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`UPDATE passkeys SET sign_count = GREATEST(sign_count, $2), backup_state = $3, last_used_at = $4 WHERE credential_id = $1`,
		credentialID, signCount, backupState, at)
	if err != nil {
		return fmt.Errorf("record passkey use: %w", err)
	}
	return nil
}

func (r *Store) RenamePasskey(ctx context.Context, userID, id uuid.UUID, name string) (Passkey, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var p Passkey
	err := r.db.Q(ctx).QueryRow(ctx,
		`UPDATE passkeys SET name = $3 WHERE id = $1 AND user_id = $2 RETURNING id, name, backup_state, created_at, last_used_at`,
		id, userID, name).Scan(&p.ID, &p.Name, &p.BackupState, &p.CreatedAt, &p.LastUsedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Passkey{}, ErrPasskeyNotFound
	}
	if err != nil {
		return Passkey{}, fmt.Errorf("rename passkey: %w", err)
	}
	return p, nil
}

func (r *Store) DeletePasskey(ctx context.Context, userID, id uuid.UUID) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	tag, err := r.db.Q(ctx).Exec(ctx, `DELETE FROM passkeys WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return fmt.Errorf("delete passkey: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrPasskeyNotFound
	}
	return nil
}
