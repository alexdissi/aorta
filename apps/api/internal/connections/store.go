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

const connectionColumns = `id, user_id, provider, status, external_account_id, scopes, connected_at, last_synced_at,
	last_attempt_at, sync_started_at, backfilled_at, last_error`

func scanConnection(row pgx.Row) (Connection, error) {
	var c Connection
	err := row.Scan(&c.ID, &c.UserID, &c.Provider, &c.Status, &c.ExternalAccountID, &c.Scopes, &c.ConnectedAt,
		&c.LastSyncedAt, &c.LastAttemptAt, &c.SyncStartedAt, &c.BackfilledAt, &c.LastError)
	return c, err
}

func (r *Store) List(ctx context.Context, userID uuid.UUID) ([]Connection, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	rows, err := r.db.Q(ctx).Query(ctx,
		`SELECT `+connectionColumns+` FROM health_connections WHERE user_id = $1 ORDER BY connected_at`, userID)
	if err != nil {
		return nil, fmt.Errorf("list connections: %w", err)
	}
	out, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Connection, error) { return scanConnection(row) })
	if err != nil {
		return nil, fmt.Errorf("scan connections: %w", err)
	}
	return out, nil
}

func (r *Store) ByProvider(ctx context.Context, userID uuid.UUID, provider string) (Connection, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	c, err := scanConnection(r.db.Q(ctx).QueryRow(ctx,
		`SELECT `+connectionColumns+` FROM health_connections WHERE user_id = $1 AND provider = $2 FOR UPDATE`,
		userID, provider))
	if errors.Is(err, pgx.ErrNoRows) {
		return Connection{}, errNoConnection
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
		 SET status = 'active', scopes = $2, external_account_id = COALESCE(NULLIF($3, ''), external_account_id),
		   last_error = NULL, last_attempt_at = NULL, connected_at = $4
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

func (r *Store) Secret(ctx context.Context, connectionID uuid.UUID) (sealedSecret, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var s sealedSecret
	err := r.db.Q(ctx).QueryRow(ctx,
		`SELECT access_token, refresh_token, expires_at FROM health_connection_secrets WHERE connection_id = $1`, connectionID,
	).Scan(&s.AccessToken, &s.RefreshToken, &s.ExpiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return s, ErrConnectionNotFound
	}
	if err != nil {
		return s, fmt.Errorf("read connection secret: %w", err)
	}
	return s, nil
}

func (r *Store) Delete(ctx context.Context, userID, id uuid.UUID) (revokedSecret, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var out revokedSecret
	err := r.db.Q(ctx).QueryRow(ctx,
		`WITH s AS (SELECT access_token, refresh_token FROM health_connection_secrets WHERE connection_id = $1)
		 DELETE FROM health_connections WHERE id = $1 AND user_id = $2
		 RETURNING provider, (SELECT access_token FROM s), (SELECT refresh_token FROM s)`,
		id, userID).Scan(&out.Provider, &out.AccessToken, &out.RefreshToken)
	if errors.Is(err, pgx.ErrNoRows) {
		return revokedSecret{}, ErrConnectionNotFound
	}
	if err != nil {
		return revokedSecret{}, fmt.Errorf("delete connection: %w", err)
	}
	return out, nil
}

type claimWindow struct {
	Every time.Duration
	Stale time.Duration
	Limit int
}

func scanClaims(rows pgx.Rows) ([]Claim, error) {
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Claim, error) {
		var c Claim
		err := row.Scan(&c.ConnectionID, &c.UserID, &c.Provider, &c.Backfilled)
		return c, err
	})
}

func (r *Store) ClaimDue(ctx context.Context, w claimWindow) ([]Claim, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	now := r.now()
	rows, err := r.db.Q(ctx).Query(ctx,
		`UPDATE health_connections SET sync_started_at = $1, last_attempt_at = $1
		 WHERE id IN (
		   SELECT id FROM health_connections
		   WHERE status = 'active' AND (sync_started_at IS NULL OR sync_started_at < $2)
		     AND (last_attempt_at IS NULL OR last_attempt_at < $3)
		   ORDER BY last_attempt_at NULLS FIRST LIMIT $4 FOR UPDATE SKIP LOCKED)
		 RETURNING id, user_id, provider, backfilled_at IS NOT NULL`,
		now, now.Add(-w.Stale), now.Add(-w.Every), w.Limit)
	if err != nil {
		return nil, fmt.Errorf("claim due connections: %w", err)
	}
	out, err := scanClaims(rows)
	if err != nil {
		return nil, fmt.Errorf("scan claims: %w", err)
	}
	return out, nil
}

func (r *Store) ClaimOne(ctx context.Context, userID, id uuid.UUID, stale time.Duration) (Claim, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	now := r.now()
	var c Claim
	err := r.db.Q(ctx).QueryRow(ctx,
		`UPDATE health_connections SET sync_started_at = $3, last_attempt_at = $3
		 WHERE id = $1 AND user_id = $2 AND status = 'active' AND (sync_started_at IS NULL OR sync_started_at < $4)
		 RETURNING id, user_id, provider, backfilled_at IS NOT NULL`,
		id, userID, now, now.Add(-stale)).Scan(&c.ConnectionID, &c.UserID, &c.Provider, &c.Backfilled)
	if errors.Is(err, pgx.ErrNoRows) {
		return Claim{}, errNoConnection
	}
	if err != nil {
		return Claim{}, fmt.Errorf("claim connection: %w", err)
	}
	return c, nil
}

func (r *Store) Status(ctx context.Context, userID, id uuid.UUID) (Status, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var s Status
	err := r.db.Q(ctx).QueryRow(ctx, `SELECT status FROM health_connections WHERE id = $1 AND user_id = $2`, id, userID).Scan(&s)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrConnectionNotFound
	}
	if err != nil {
		return "", fmt.Errorf("read connection status: %w", err)
	}
	return s, nil
}

func (r *Store) FinishSync(ctx context.Context, id uuid.UUID, status Status, failure *string) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var err error
	if failure == nil {
		_, err = r.db.Q(ctx).Exec(ctx,
			`UPDATE health_connections SET sync_started_at = NULL, last_error = NULL, last_synced_at = $2,
			   backfilled_at = COALESCE(backfilled_at, $2)
			 WHERE id = $1`, id, r.now())
	} else {
		_, err = r.db.Q(ctx).Exec(ctx,
			`UPDATE health_connections SET sync_started_at = NULL, last_error = $2, status = $3 WHERE id = $1`,
			id, *failure, status)
	}
	if err != nil {
		return fmt.Errorf("finish sync: %w", err)
	}
	return nil
}
