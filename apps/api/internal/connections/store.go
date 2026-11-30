package connections

import (
	"aorta/internal/platform/database"
	"context"
	"errors"
	"fmt"
	"time"
	"uuid"

	"github.com/jackc/pgx/v5"
)

type Store struct {
	db  *database.DB
	now func() time.Time
}

func NewStore(db *database.DB, now func() time.Time) *Store {
	return &Store{db: db, now: now}
}

func (r *Store) Now() time.Time { return r.now() }

const connectionColumns = `id, user_id, provider, status, external_account_id, scopes, connected_at, last_synced_at, last_error`

func scanConnection(row pgx.Row) (Connection, error) {
	var c Connection
	err := row.Scan(&c.ID, &c.UserID, &c.Provider, &c.Status, &c.ExternalAccountID, &c.Scopes, &c.ConnectedAt, &c.LastSyncedAt, &c.LastError)
	return c, err
}

func (r *Store) ListLive(ctx context.Context, userID uuid.UUID) ([]Connection, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	rows, err := r.db.Q(ctx).Query(ctx,
		`SELECT `+connectionColumns+` FROM health_connections WHERE user_id = $1 AND status <> 'revoked' ORDER BY connected_at`, userID)
	if err != nil {
		return nil, fmt.Errorf("list connections: %w", err)
	}
	out, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Connection, error) { return scanConnection(row) })
	if err != nil {
		return nil, fmt.Errorf("scan connections: %w", err)
	}
	return out, nil
}

func (r *Store) LiveByProvider(ctx context.Context, userID uuid.UUID, provider string) (Connection, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	c, err := scanConnection(r.db.Q(ctx).QueryRow(ctx,
		`SELECT `+connectionColumns+` FROM health_connections WHERE user_id = $1 AND provider = $2 AND status <> 'revoked' FOR UPDATE`,
		userID, provider))
	if errors.Is(err, pgx.ErrNoRows) {
		return Connection{}, errNoLiveConnection
	}
	if err != nil {
		return Connection{}, fmt.Errorf("find connection: %w", err)
	}
	return c, nil
}

func (r *Store) Insert(ctx context.Context, userID uuid.UUID, provider string, g Grant) (Connection, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	c, err := scanConnection(r.db.Q(ctx).QueryRow(ctx,
		`INSERT INTO health_connections (user_id, provider, external_account_id, scopes, connected_at)
		 VALUES ($1, $2, NULLIF($3, ''), $4, $5) RETURNING `+connectionColumns,
		userID, provider, g.ExternalAccountID, g.Scopes, r.now()))
	if err != nil {
		return Connection{}, fmt.Errorf("insert connection: %w", err)
	}
	return c, nil
}

func (r *Store) Reauthorize(ctx context.Context, id uuid.UUID, g Grant) (Connection, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	c, err := scanConnection(r.db.Q(ctx).QueryRow(ctx,
		`UPDATE health_connections
		 SET status = 'active', scopes = $2, external_account_id = COALESCE(NULLIF($3, ''), external_account_id), last_error = NULL, connected_at = $4
		 WHERE id = $1 RETURNING `+connectionColumns,
		id, g.Scopes, g.ExternalAccountID, r.now()))
	if err != nil {
		return Connection{}, fmt.Errorf("reauthorize connection: %w", err)
	}
	return c, nil
}

func (r *Store) SaveSecret(ctx context.Context, connectionID uuid.UUID, access string, refresh *string, expiresAt *time.Time) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`INSERT INTO health_connection_secrets (connection_id, access_token, refresh_token, expires_at) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (connection_id) DO UPDATE SET
		   access_token = EXCLUDED.access_token,
		   refresh_token = COALESCE(EXCLUDED.refresh_token, health_connection_secrets.refresh_token),
		   expires_at = EXCLUDED.expires_at`,
		connectionID, access, refresh, expiresAt)
	if err != nil {
		return fmt.Errorf("save connection secret: %w", err)
	}
	return nil
}

func (r *Store) Revoke(ctx context.Context, userID, id uuid.UUID) (revokedSecret, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var out revokedSecret
	err := r.db.Q(ctx).QueryRow(ctx,
		`UPDATE health_connections SET status = 'revoked', revoked_at = $3
		 WHERE id = $1 AND user_id = $2 AND status <> 'revoked' RETURNING provider`,
		id, userID, r.now()).Scan(&out.Provider)
	if errors.Is(err, pgx.ErrNoRows) {
		return revokedSecret{}, ErrConnectionNotFound
	}
	if err != nil {
		return revokedSecret{}, fmt.Errorf("revoke connection: %w", err)
	}
	err = r.db.Q(ctx).QueryRow(ctx,
		`DELETE FROM health_connection_secrets WHERE connection_id = $1 RETURNING access_token, refresh_token`, id,
	).Scan(&out.AccessToken, &out.RefreshToken)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return revokedSecret{}, fmt.Errorf("delete connection secret: %w", err)
	}
	return out, nil
}
