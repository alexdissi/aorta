package users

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

const userColumns = `id, email, email_verified_at IS NOT NULL, display_name, avatar_url, locale, created_at,
	birth_date, sex, sleep_goal_minutes, to_char(bedtime, 'HH24:MI'), steps_goal, zone_minutes_goal, onboarded_at, timezone, dashboard`

func scanUser(row pgx.Row) (User, error) {
	var u User
	err := row.Scan(&u.ID, &u.Email, &u.EmailVerified, &u.DisplayName, &u.AvatarURL, &u.Locale, &u.CreatedAt,
		&u.BirthDate, &u.Sex, &u.Goals.SleepMinutes, &u.Goals.Bedtime, &u.Goals.Steps, &u.Goals.ZoneMinutes, &u.OnboardedAt, &u.Timezone, &u.Dashboard)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrUserNotFound
	}
	if err != nil {
		return User{}, fmt.Errorf("scan user: %w", err)
	}
	return u, nil
}

func (r *Store) ByID(ctx context.Context, id uuid.UUID) (User, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	return scanUser(r.db.Q(ctx).QueryRow(ctx, `SELECT `+userColumns+` FROM users WHERE id = $1`, id))
}

func (r *Store) Update(ctx context.Context, id uuid.UUID, p Patch) (User, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	return scanUser(r.db.Q(ctx).QueryRow(ctx,
		`UPDATE users SET display_name = COALESCE($2, display_name), locale = COALESCE($3, locale), timezone = COALESCE($4, timezone)
		 WHERE id = $1 RETURNING `+userColumns,
		id, p.DisplayName, p.Locale, p.Timezone))
}

func (r *Store) CompleteOnboarding(ctx context.Context, id uuid.UUID, o Onboarding) (User, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	return scanUser(r.db.Q(ctx).QueryRow(ctx,
		`UPDATE users SET display_name = $2, birth_date = $3, sex = $4, sleep_goal_minutes = $5,
		 bedtime = $6::time, steps_goal = $7, zone_minutes_goal = $8, onboarded_at = COALESCE(onboarded_at, $9),
		 dashboard = COALESCE($10, dashboard)
		 WHERE id = $1 RETURNING `+userColumns,
		id, o.DisplayName, o.BirthDate, o.Sex, o.Goals.SleepMinutes, o.Goals.Bedtime, o.Goals.Steps, o.Goals.ZoneMinutes, r.now(), o.Dashboard))
}

func (r *Store) UpdateGoals(ctx context.Context, id uuid.UUID, g Goals) (User, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	return scanUser(r.db.Q(ctx).QueryRow(ctx,
		`UPDATE users SET sleep_goal_minutes = $2, bedtime = $3::time, steps_goal = $4, zone_minutes_goal = $5
		 WHERE id = $1 RETURNING `+userColumns,
		id, g.SleepMinutes, g.Bedtime, g.Steps, g.ZoneMinutes))
}

func (r *Store) UpdateDashboard(ctx context.Context, id uuid.UUID, widgets []Widget) (User, error) {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	return scanUser(r.db.Q(ctx).QueryRow(ctx, `UPDATE users SET dashboard = $2 WHERE id = $1 RETURNING `+userColumns, id, widgets))
}

func (r *Store) Timezone(ctx context.Context, id uuid.UUID) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, database.ReadTimeout)
	defer cancel()
	var tz string
	err := r.db.Q(ctx).QueryRow(ctx, `SELECT timezone FROM users WHERE id = $1`, id).Scan(&tz)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrUserNotFound
	}
	if err != nil {
		return "", fmt.Errorf("read timezone: %w", err)
	}
	return tz, nil
}

func (r *Store) Delete(ctx context.Context, id uuid.UUID) error {
	ctx, cancel := context.WithTimeout(ctx, database.WriteTimeout)
	defer cancel()
	tag, err := r.db.Q(ctx).Exec(ctx, `DELETE FROM users WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete user: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}
