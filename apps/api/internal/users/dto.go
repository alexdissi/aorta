package users

import (
	"aorta/internal/platform/httpx"
	"time"
	"uuid"
)

const maxDisplayName = 100

type MeOutput struct {
	ID            uuid.UUID `json:"id"`
	Email         string    `json:"email"`
	EmailVerified bool      `json:"email_verified"`
	DisplayName   string    `json:"display_name"`
	AvatarURL     *string   `json:"avatar_url"`
	Locale        string    `json:"locale"`
	CreatedAt     time.Time `json:"created_at"`
}

func toMe(u User) MeOutput {
	return MeOutput(u)
}

type UpdateInput struct {
	DisplayName *string `json:"display_name"`
	Locale      *string `json:"locale"`
}

func (in *UpdateInput) Validate(f *httpx.Fields) {
	if in.DisplayName != nil {
		f.MaxLen("display_name", *in.DisplayName, maxDisplayName)
	}
	if in.Locale != nil {
		f.OneOf("locale", *in.Locale, "fr", "en")
	}
}
