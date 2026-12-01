package users

import (
	"time"
	"uuid"
)

type User struct {
	ID            uuid.UUID
	Email         string
	EmailVerified bool
	DisplayName   string
	AvatarURL     *string
	Locale        string
	CreatedAt     time.Time
	BirthDate     *time.Time
	Sex           *string
	Goals         Goals
	OnboardedAt   *time.Time
	Timezone      string
	Dashboard     []Widget
}

type Widget struct {
	Kind string `json:"kind"`
	Size string `json:"size"`
}

type Goals struct {
	SleepMinutes int
	Bedtime      *string
	Steps        int
	ZoneMinutes  int
}

type Patch struct {
	DisplayName *string
	Locale      *string
	Timezone    *string
}

type Onboarding struct {
	DisplayName string
	BirthDate   time.Time
	Sex         *string
	Goals       Goals
	Dashboard   []Widget
}
