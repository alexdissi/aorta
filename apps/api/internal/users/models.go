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
}

type Patch struct {
	DisplayName *string
	Locale      *string
}
