package mcp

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

func (r *Store) InsertClient(ctx context.Context, c Client) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`INSERT INTO mcp_clients (id, name, redirect_uris, created_at) VALUES ($1, $2, $3, $4)`,
		c.ID, c.Name, c.RedirectURIs, r.now())
	if err != nil {
		return fmt.Errorf("insert mcp client: %w", err)
	}
	return nil
}

func (r *Store) UpsertClient(ctx context.Context, c Client) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`INSERT INTO mcp_clients (id, name, redirect_uris, created_at) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, redirect_uris = EXCLUDED.redirect_uris`,
		c.ID, c.Name, c.RedirectURIs, r.now())
	if err != nil {
		return fmt.Errorf("upsert mcp client: %w", err)
	}
	return nil
}

func (r *Store) Client(ctx context.Context, id string) (Client, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var c Client
	err := r.db.Q(ctx).QueryRow(ctx, `SELECT id, name, redirect_uris FROM mcp_clients WHERE id = $1`, id).
		Scan(&c.ID, &c.Name, &c.RedirectURIs)
	if errors.Is(err, pgx.ErrNoRows) {
		return Client{}, errInvalidClient
	}
	if err != nil {
		return Client{}, fmt.Errorf("get mcp client: %w", err)
	}
	return c, nil
}

func (r *Store) InsertRequest(ctx context.Context, req authRequest) (uuid.UUID, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var id uuid.UUID
	err := r.db.Q(ctx).QueryRow(ctx,
		`INSERT INTO mcp_auth_requests (client_id, redirect_uri, state, code_challenge, expires_at, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
		req.ClientID, req.RedirectURI, req.State, req.CodeChallenge, req.ExpiresAt, r.now()).Scan(&id)
	if err != nil {
		return uuid.UUID{}, fmt.Errorf("insert mcp request: %w", err)
	}
	return id, nil
}

func (r *Store) ViewRequest(ctx context.Context, id, userID uuid.UUID) (authRequest, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var req authRequest
	err := r.db.Q(ctx).QueryRow(ctx,
		`WITH a AS (
		   UPDATE mcp_auth_requests SET viewer_user_id = COALESCE(viewer_user_id, $2)
		   WHERE id = $1 AND expires_at > $3 AND (viewer_user_id IS NULL OR viewer_user_id = $2)
		   RETURNING client_id, redirect_uri, state, code_challenge
		 )
		 SELECT a.client_id, c.name, a.redirect_uri, a.state, a.code_challenge FROM a JOIN mcp_clients c ON c.id = a.client_id`,
		id, userID, r.now()).Scan(&req.ClientID, &req.ClientName, &req.RedirectURI, &req.State, &req.CodeChallenge)
	if errors.Is(err, pgx.ErrNoRows) {
		return authRequest{}, ErrRequestNotFound
	}
	if err != nil {
		return authRequest{}, fmt.Errorf("view mcp request: %w", err)
	}
	return req, nil
}

func (r *Store) ConsumeRequest(ctx context.Context, id, userID uuid.UUID) (authRequest, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var req authRequest
	err := r.db.Q(ctx).QueryRow(ctx,
		`DELETE FROM mcp_auth_requests WHERE id = $1 AND expires_at > $2 AND viewer_user_id = $3
		 RETURNING client_id, redirect_uri, state, code_challenge`,
		id, r.now(), userID).Scan(&req.ClientID, &req.RedirectURI, &req.State, &req.CodeChallenge)
	if errors.Is(err, pgx.ErrNoRows) {
		return authRequest{}, ErrRequestNotFound
	}
	if err != nil {
		return authRequest{}, fmt.Errorf("consume mcp request: %w", err)
	}
	return req, nil
}

func (r *Store) InsertGrant(ctx context.Context, clientID string, userID uuid.UUID) (uuid.UUID, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var id uuid.UUID
	err := r.db.Q(ctx).QueryRow(ctx,
		`INSERT INTO mcp_grants (client_id, user_id, created_at) VALUES ($1, $2, $3) RETURNING id`,
		clientID, userID, r.now()).Scan(&id)
	if err != nil {
		return uuid.UUID{}, fmt.Errorf("insert mcp grant: %w", err)
	}
	return id, nil
}

func (r *Store) InsertToken(ctx context.Context, hash []byte, kind string, grantID uuid.UUID, redirectURI, challenge string, expiresAt time.Time) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`INSERT INTO mcp_tokens (token_hash, kind, grant_id, redirect_uri, code_challenge, expires_at, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		hash, kind, grantID, redirectURI, challenge, expiresAt, r.now())
	if err != nil {
		return fmt.Errorf("insert mcp token: %w", err)
	}
	return nil
}

func (r *Store) ConsumeToken(ctx context.Context, hash []byte, kind string) (token, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var t token
	err := r.db.Q(ctx).QueryRow(ctx,
		`UPDATE mcp_tokens t SET consumed_at = $3 FROM mcp_grants g
		 WHERE t.token_hash = $1 AND t.kind = $2 AND t.expires_at > $3 AND t.consumed_at IS NULL
		   AND g.id = t.grant_id AND g.revoked_at IS NULL
		 RETURNING t.grant_id, t.redirect_uri, t.code_challenge, g.client_id`,
		hash, kind, r.now()).Scan(&t.GrantID, &t.RedirectURI, &t.CodeChallenge, &t.ClientID)
	if errors.Is(err, pgx.ErrNoRows) {
		return token{}, errInvalidGrant
	}
	if err != nil {
		return token{}, fmt.Errorf("consume mcp token: %w", err)
	}
	return t, nil
}

func (r *Store) RevokeGrantOfSpentToken(ctx context.Context, hash []byte, kind string) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx,
		`WITH revoked AS (
		   UPDATE mcp_grants SET revoked_at = $3
		   WHERE revoked_at IS NULL
		     AND id = (SELECT grant_id FROM mcp_tokens WHERE token_hash = $1 AND kind = $2 AND consumed_at IS NOT NULL)
		   RETURNING id
		 )
		 DELETE FROM mcp_tokens WHERE grant_id IN (SELECT id FROM revoked)`,
		hash, kind, r.now())
	if err != nil {
		return fmt.Errorf("revoke replayed mcp grant: %w", err)
	}
	return nil
}

func (r *Store) AccessToken(ctx context.Context, hash []byte) (token, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var t token
	err := r.db.Q(ctx).QueryRow(ctx,
		`SELECT t.grant_id, g.user_id, g.last_used_at
		 FROM mcp_tokens t JOIN mcp_grants g ON g.id = t.grant_id
		 WHERE t.token_hash = $1 AND t.kind = 'access' AND t.expires_at > $2 AND g.revoked_at IS NULL`,
		hash, r.now()).Scan(&t.GrantID, &t.UserID, &t.LastUsedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return token{}, errInvalidToken
	}
	if err != nil {
		return token{}, fmt.Errorf("get mcp access token: %w", err)
	}
	return t, nil
}

func (r *Store) TouchGrant(ctx context.Context, grantID uuid.UUID) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err := r.db.Q(ctx).Exec(ctx, `UPDATE mcp_grants SET last_used_at = $2 WHERE id = $1`, grantID, r.now())
	if err != nil {
		return fmt.Errorf("touch mcp grant: %w", err)
	}
	return nil
}

func (r *Store) Connections(ctx context.Context, userID uuid.UUID) ([]Connection, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	rows, err := r.db.Q(ctx).Query(ctx,
		`SELECT g.id, c.name, g.created_at, g.last_used_at
		 FROM mcp_grants g JOIN mcp_clients c ON c.id = g.client_id
		 WHERE g.user_id = $1 AND g.revoked_at IS NULL
		   AND EXISTS (SELECT 1 FROM mcp_tokens t WHERE t.grant_id = g.id AND t.kind <> 'code')
		 ORDER BY g.created_at DESC`, userID)
	if err != nil {
		return nil, fmt.Errorf("list mcp connections: %w", err)
	}
	out, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Connection, error) {
		var c Connection
		return c, row.Scan(&c.ID, &c.ClientName, &c.CreatedAt, &c.LastUsedAt)
	})
	if err != nil {
		return nil, fmt.Errorf("scan mcp connections: %w", err)
	}
	return out, nil
}

func (r *Store) RevokeGrant(ctx context.Context, userID, grantID uuid.UUID) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var id uuid.UUID
	err := r.db.Q(ctx).QueryRow(ctx,
		`WITH revoked AS (
		   UPDATE mcp_grants SET revoked_at = $3 WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL RETURNING id
		 ), purged AS (
		   DELETE FROM mcp_tokens WHERE grant_id IN (SELECT id FROM revoked)
		 )
		 SELECT id FROM revoked`,
		grantID, userID, r.now()).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrConnectionNotFound
	}
	if err != nil {
		return fmt.Errorf("revoke mcp grant: %w", err)
	}
	return nil
}

func (r *Store) PurgeExpired(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	now := r.now()
	_, err := r.db.Q(ctx).Exec(ctx, `DELETE FROM mcp_auth_requests WHERE expires_at < $1`, now)
	if err != nil {
		return fmt.Errorf("purge mcp requests: %w", err)
	}
	_, err = r.db.Q(ctx).Exec(ctx, `DELETE FROM mcp_tokens WHERE expires_at < $1`, now.Add(-24*time.Hour))
	if err != nil {
		return fmt.Errorf("purge mcp tokens: %w", err)
	}
	return nil
}
