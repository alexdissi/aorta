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

type Store struct {
	db  *database.DB
	now func() time.Time
}

func NewStore(db *database.DB, now func() time.Time) *Store {
	return &Store{db: db, now: now}
}

func (r *Store) Now() time.Time { return r.now() }

func (r *Store) InsertUser(ctx context.Context, a newAccount) (uuid.UUID, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	var verifiedAt *time.Time
	if a.EmailVerified {
		t := r.now()
		verifiedAt = &t
	}
	var id uuid.UUID
	err := r.db.Q(ctx).QueryRow(ctx,
		`INSERT INTO users (email, email_verified_at, display_name, avatar_url, locale)
		 VALUES ($1, $2, $3, $4, $5) RETURNING id`,
		a.Email, verifiedAt, a.DisplayName, a.AvatarURL, a.Locale).Scan(&id)
	if database.IsUniqueViolation(err, "users_email_key") {
		return uuid.Nil(), errEmailTaken
	}
	if err != nil {
		return uuid.Nil(), fmt.Errorf("insert user: %w", err)
	}
	return id, nil
}

const userColumns = `id, email, email_verified_at IS NOT NULL, display_name, locale`

func scanUser(row pgx.Row) (User, error) {
	var u User
	err := row.Scan(&u.ID, &u.Email, &u.EmailVerified, &u.DisplayName, &u.Locale)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, errUserNotFound
	}
	if err != nil {
		return User{}, fmt.Errorf("scan user: %w", err)
	}
	return u, nil
}

func (r *Store) UserByEmail(ctx context.Context, email string) (User, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	return scanUser(r.db.Q(ctx).QueryRow(ctx, `SELECT `+userColumns+` FROM users WHERE email = $1`, email))
}

func (r *Store) UserByID(ctx context.Context, id uuid.UUID) (User, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	return scanUser(r.db.Q(ctx).QueryRow(ctx, `SELECT `+userColumns+` FROM users WHERE id = $1`, id))
}

func (r *Store) SignInMethods(ctx context.Context, userID uuid.UUID) (SignInMethods, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var m SignInMethods
	err := r.db.Q(ctx).QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM password_credentials WHERE user_id = $1),
		        (SELECT count(*) FROM passkeys WHERE user_id = $1),
		        COALESCE((SELECT array_agg(provider ORDER BY provider) FROM user_identities WHERE user_id = $1), '{}')`,
		userID).Scan(&m.Password, &m.Passkeys, &m.Providers)
	if err != nil {
		return SignInMethods{}, fmt.Errorf("read sign-in methods: %w", err)
	}
	return m, nil
}

func (r *Store) LockUser(ctx context.Context, userID uuid.UUID) error {
	err := database.RequireTx(ctx)
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	_, err = r.db.Q(ctx).Exec(ctx, `SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, userID)
	if err != nil {
		return fmt.Errorf("lock user: %w", err)
	}
	return nil
}
