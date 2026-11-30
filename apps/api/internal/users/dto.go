package users

import (
	"aorta/internal/platform/httpx"
	"regexp"
	"strings"
	"time"
	"uuid"
)

const (
	maxDisplayName = 100
	dateLayout     = "2006-01-02"
)

var clockTime = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)

type GoalsOutput struct {
	SleepMinutes int     `json:"sleep_minutes"`
	Bedtime      *string `json:"bedtime"`
	Steps        int     `json:"steps"`
	ZoneMinutes  int     `json:"zone_minutes"`
}

type MeOutput struct {
	ID            uuid.UUID   `json:"id"`
	Email         string      `json:"email"`
	EmailVerified bool        `json:"email_verified"`
	DisplayName   string      `json:"display_name"`
	AvatarURL     *string     `json:"avatar_url"`
	Locale        string      `json:"locale"`
	CreatedAt     time.Time   `json:"created_at"`
	BirthDate     *string     `json:"birth_date"`
	Sex           *string     `json:"sex"`
	Goals         GoalsOutput `json:"goals"`
	Onboarded     bool        `json:"onboarded"`
	Timezone      string      `json:"timezone"`
}

func toMe(u User) MeOutput {
	var birth *string
	if u.BirthDate != nil {
		formatted := u.BirthDate.Format(dateLayout)
		birth = &formatted
	}
	return MeOutput{
		ID:            u.ID,
		Email:         u.Email,
		EmailVerified: u.EmailVerified,
		DisplayName:   u.DisplayName,
		AvatarURL:     u.AvatarURL,
		Locale:        u.Locale,
		CreatedAt:     u.CreatedAt,
		BirthDate:     birth,
		Sex:           u.Sex,
		Goals:         GoalsOutput(u.Goals),
		Onboarded:     u.OnboardedAt != nil,
		Timezone:      u.Timezone,
	}
}

type UpdateInput struct {
	DisplayName *string `json:"display_name"`
	Locale      *string `json:"locale"`
	Timezone    *string `json:"timezone"`
}

func (in *UpdateInput) Validate(f *httpx.Fields) {
	if in.DisplayName != nil {
		f.MaxLen("display_name", *in.DisplayName, maxDisplayName)
	}
	if in.Locale != nil {
		f.OneOf("locale", *in.Locale, "fr", "en")
	}
	if in.Timezone != nil {
		_, err := time.LoadLocation(*in.Timezone)
		if err != nil || *in.Timezone == "" || *in.Timezone == "Local" || len(*in.Timezone) > 64 {
			f.Add("timezone", "must be an IANA time zone")
		}
	}
}

type OnboardingInput struct {
	DisplayName string      `json:"display_name"`
	BirthDate   string      `json:"birth_date"`
	Sex         *string     `json:"sex"`
	Goals       GoalsOutput `json:"goals"`
}

func (in *OnboardingInput) Validate(f *httpx.Fields) {
	f.Require("display_name", in.DisplayName)
	f.MaxLen("display_name", in.DisplayName, maxDisplayName)
	born, err := time.Parse(dateLayout, in.BirthDate)
	adult := time.Now().AddDate(-13, 0, 0)
	if err != nil || born.Year() < 1900 || born.After(adult) {
		f.Add("birth_date", "must be a date between 1900 and 13 years ago")
	}
	if in.Sex != nil {
		f.OneOf("sex", *in.Sex, "female", "male")
	}
	in.Goals.validate(f, "goals.")
}

func (g *GoalsOutput) validate(f *httpx.Fields, prefix string) {
	f.Range(prefix+"sleep_minutes", g.SleepMinutes, 300, 660)
	f.Range(prefix+"steps", g.Steps, 1000, 30000)
	f.Range(prefix+"zone_minutes", g.ZoneMinutes, 5, 120)
	if g.Bedtime != nil && !clockTime.MatchString(*g.Bedtime) {
		f.Add(prefix+"bedtime", "must be HH:MM")
	}
}

type GoalsInput struct {
	GoalsOutput
}

func (in *GoalsInput) Validate(f *httpx.Fields) { in.validate(f, "") }

func (in *OnboardingInput) toOnboarding() Onboarding {
	born, _ := time.Parse(dateLayout, in.BirthDate)
	return Onboarding{
		DisplayName: strings.TrimSpace(in.DisplayName),
		BirthDate:   born,
		Sex:         in.Sex,
		Goals:       Goals(in.Goals),
	}
}
