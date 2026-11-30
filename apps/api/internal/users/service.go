package users

import (
	"aorta/internal/platform/database"
	"aorta/internal/platform/httpx"
	"context"
	"strings"
	"uuid"
)

type authService interface {
	RequireRecent(id httpx.Identity) error
	ForgetUser(ctx context.Context, email string) error
}

type connectionsService interface {
	DisconnectAll(ctx context.Context, userID uuid.UUID) error
}

type Deps struct {
	Store       *Store
	Tx          database.Transactor
	Auth        authService
	Connections connectionsService
}

type Service struct {
	store       *Store
	tx          database.Transactor
	auth        authService
	connections connectionsService
}

func NewService(d Deps) *Service {
	return &Service{store: d.Store, tx: d.Tx, auth: d.Auth, connections: d.Connections}
}

func (s *Service) Me(ctx context.Context, userID uuid.UUID) (MeOutput, error) {
	u, err := s.store.ByID(ctx, userID)
	if err != nil {
		return MeOutput{}, err
	}
	return toMe(u), nil
}

func (s *Service) Update(ctx context.Context, userID uuid.UUID, in UpdateInput) (MeOutput, error) {
	patch := Patch{Locale: in.Locale}
	if in.DisplayName != nil {
		name := strings.TrimSpace(*in.DisplayName)
		patch.DisplayName = &name
	}
	u, err := s.store.Update(ctx, userID, patch)
	if err != nil {
		return MeOutput{}, err
	}
	return toMe(u), nil
}

func (s *Service) CompleteOnboarding(ctx context.Context, userID uuid.UUID, in OnboardingInput) (MeOutput, error) {
	u, err := s.store.CompleteOnboarding(ctx, userID, in.toOnboarding())
	if err != nil {
		return MeOutput{}, err
	}
	return toMe(u), nil
}

func (s *Service) UpdateGoals(ctx context.Context, userID uuid.UUID, in GoalsInput) (MeOutput, error) {
	u, err := s.store.UpdateGoals(ctx, userID, Goals(in.GoalsOutput))
	if err != nil {
		return MeOutput{}, err
	}
	return toMe(u), nil
}

func (s *Service) Delete(ctx context.Context, id httpx.Identity) error {
	err := s.auth.RequireRecent(id)
	if err != nil {
		return err
	}
	u, err := s.store.ByID(ctx, id.UserID)
	if err != nil {
		return err
	}
	err = s.connections.DisconnectAll(ctx, id.UserID)
	if err != nil {
		return err
	}
	return s.tx.InTx(ctx, func(ctx context.Context) error {
		err := s.auth.ForgetUser(ctx, u.Email)
		if err != nil {
			return err
		}
		return s.store.Delete(ctx, id.UserID)
	})
}
