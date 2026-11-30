package auth

import (
	"aorta/internal/platform/httpx"
	"strings"
	"time"
	"uuid"
)

func normalizeEmail(raw string) string { return strings.ToLower(strings.TrimSpace(raw)) }

func validLocale(f *httpx.Fields, locale string) {
	if locale != "" {
		f.OneOf("locale", locale, "fr", "en")
	}
}

type PasswordRegisterInput struct {
	Email       string `json:"email"`
	Password    string `json:"password"`
	DisplayName string `json:"display_name"`
	Locale      string `json:"locale"`
}

func (in *PasswordRegisterInput) Validate(f *httpx.Fields) {
	f.Email("email", in.Email)
	f.Require("password", in.Password)
	f.MaxLen("display_name", in.DisplayName, maxDisplayName)
	validLocale(f, in.Locale)
}

type PasswordRegisterVerifyInput struct {
	FlowID string `json:"flow_id"`
	Email  string `json:"email"`
	Code   string `json:"code"`
	Client string `json:"client"`
}

func (in *PasswordRegisterVerifyInput) Validate(f *httpx.Fields) {
	f.Require("flow_id", in.FlowID)
	f.Email("email", in.Email)
	f.Require("code", in.Code)
}

type PasswordLoginInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Client   string `json:"client"`
}

func (in *PasswordLoginInput) Validate(f *httpx.Fields) {
	f.Require("email", in.Email)
	f.Require("password", in.Password)
}

type PasswordForgotInput struct {
	Email string `json:"email"`
}

func (in *PasswordForgotInput) Validate(f *httpx.Fields) { f.Email("email", in.Email) }

type PasswordResetInput struct {
	Email    string `json:"email"`
	Code     string `json:"code"`
	Password string `json:"password"`
	Client   string `json:"client"`
}

func (in *PasswordResetInput) Validate(f *httpx.Fields) {
	f.Email("email", in.Email)
	f.Require("code", in.Code)
	f.Require("password", in.Password)
}

type PasswordChangeInput struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

func (in *PasswordChangeInput) Validate(f *httpx.Fields) { f.Require("new_password", in.NewPassword) }

type PasskeyRegisterInput struct {
	Email       string `json:"email"`
	DisplayName string `json:"display_name"`
	Locale      string `json:"locale"`
}

func (in *PasskeyRegisterInput) Validate(f *httpx.Fields) {
	f.Email("email", in.Email)
	f.MaxLen("display_name", in.DisplayName, maxDisplayName)
	validLocale(f, in.Locale)
}

type PasskeyRegisterVerifyInput struct {
	Email string `json:"email"`
	Code  string `json:"code"`
}

func (in *PasskeyRegisterVerifyInput) Validate(f *httpx.Fields) {
	f.Email("email", in.Email)
	f.Require("code", in.Code)
}

type PasskeyRenameInput struct {
	Name string `json:"name"`
}

func (in *PasskeyRenameInput) Validate(f *httpx.Fields) {
	f.Require("name", in.Name)
	f.MaxLen("name", in.Name, maxPasskeyName)
}

type CeremonyFinish struct {
	FlowID string
	Body   []byte
	Client Client
	Name   string
}

type FlowOutput struct {
	FlowID string `json:"flow_id"`
}

type CeremonyOutput struct {
	FlowID  string `json:"flow_id"`
	Options any    `json:"options"`
}

type SessionOutput struct {
	Token     string    `json:"token,omitempty"`
	ExpiresAt time.Time `json:"expires_at"`
}

type SessionItem struct {
	ID         uuid.UUID `json:"id"`
	Method     Method    `json:"method"`
	Client     Client    `json:"client"`
	IPAddress  string    `json:"ip_address"`
	UserAgent  string    `json:"user_agent"`
	CreatedAt  time.Time `json:"created_at"`
	LastSeenAt time.Time `json:"last_seen_at"`
	Current    bool      `json:"current"`
}

type PasskeyItem struct {
	ID         uuid.UUID  `json:"id"`
	Name       string     `json:"name"`
	Synced     bool       `json:"synced"`
	CreatedAt  time.Time  `json:"created_at"`
	LastUsedAt *time.Time `json:"last_used_at"`
}

func toPasskeyItem(p Passkey) PasskeyItem {
	return PasskeyItem{ID: p.ID, Name: p.Name, Synced: p.BackupState, CreatedAt: p.CreatedAt, LastUsedAt: p.LastUsedAt}
}

type MethodsOutput struct {
	Password  bool     `json:"password"`
	Passkeys  int      `json:"passkeys"`
	Providers []string `json:"providers"`
}
