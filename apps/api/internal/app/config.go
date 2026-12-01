package app

import (
	"errors"
	"fmt"
	"net/url"
	"strings"
)

type Config struct {
	DatabaseURL    string
	AppURL         string
	Secret         []byte
	GoogleClientID string
	GoogleSecret   string
	StravaClientID string
	StravaSecret   string
	ResendAPIKey   string
}

func (c Config) Production() bool { return strings.HasPrefix(c.AppURL, "https://") }

func (c Config) GoogleEnabled() bool { return c.GoogleClientID != "" && c.GoogleSecret != "" }

func (c Config) StravaEnabled() bool { return c.StravaClientID != "" && c.StravaSecret != "" }

func (c Config) host() string {
	u, _ := url.Parse(c.AppURL)
	return u.Hostname()
}

func (c Config) origin() string {
	u, _ := url.Parse(c.AppURL)
	return u.Scheme + "://" + u.Host
}

func (c Config) MailFrom() string { return "Aorta <no-reply@" + c.host() + ">" }

func LoadConfig(getenv func(string) string) (Config, error) {
	cfg := Config{
		DatabaseURL:    getenv("DATABASE_URL"),
		AppURL:         strings.TrimRight(getenv("APP_URL"), "/"),
		Secret:         []byte(getenv("SECRET_KEY")),
		GoogleClientID: getenv("GOOGLE_CLIENT_ID"),
		GoogleSecret:   getenv("GOOGLE_CLIENT_SECRET"),
		StravaClientID: getenv("STRAVA_CLIENT_ID"),
		StravaSecret:   getenv("STRAVA_CLIENT_SECRET"),
		ResendAPIKey:   getenv("RESEND_API_KEY"),
	}
	var errs []error
	if cfg.DatabaseURL == "" {
		errs = append(errs, errors.New("DATABASE_URL is required"))
	}
	u, err := url.Parse(cfg.AppURL)
	if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
		errs = append(errs, errors.New("APP_URL must be an absolute http(s) URL"))
	}
	if len(cfg.Secret) < 32 {
		errs = append(errs, errors.New("SECRET_KEY must be at least 32 characters"))
	}
	if cfg.Production() && cfg.ResendAPIKey == "" {
		errs = append(errs, errors.New("RESEND_API_KEY is required with an https APP_URL"))
	}
	if len(errs) > 0 {
		return Config{}, fmt.Errorf("config: %w", errors.Join(errs...))
	}
	return cfg, nil
}
