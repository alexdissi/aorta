package strava

import (
	"aorta/internal/connections"
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"golang.org/x/oauth2"
)

var Scopes = []string{"read", "activity:read_all"}

type Config struct {
	ClientID     string
	ClientSecret string
	RedirectURL  string
	Endpoint     oauth2.Endpoint
	DeauthURL    string
	APIBase      string
	RetryDelay   time.Duration
	HTTP         *http.Client
}

type Provider struct {
	oauth     *oauth2.Config
	http      *http.Client
	deauthURL string
	api       *client
}

func New(c Config) *Provider {
	if c.Endpoint.TokenURL == "" {
		c.Endpoint = oauth2.Endpoint{
			AuthURL: "https://www.strava.com/oauth/authorize", TokenURL: "https://www.strava.com/oauth/token",
			AuthStyle: oauth2.AuthStyleInParams,
		}
	}
	if c.DeauthURL == "" {
		c.DeauthURL = "https://www.strava.com/oauth/deauthorize"
	}
	if c.APIBase == "" {
		c.APIBase = "https://www.strava.com/api/v3"
	}
	if c.RetryDelay == 0 {
		c.RetryDelay = 2 * time.Second
	}
	if c.HTTP == nil {
		c.HTTP = &http.Client{Timeout: 30 * time.Second}
	}
	return &Provider{
		oauth: &oauth2.Config{
			ClientID: c.ClientID, ClientSecret: c.ClientSecret, RedirectURL: c.RedirectURL, Endpoint: c.Endpoint,
			Scopes: []string{strings.Join(Scopes, ",")},
		},
		http:      c.HTTP,
		deauthURL: c.DeauthURL,
		api:       &client{base: c.APIBase, http: c.HTTP, retryDelay: c.RetryDelay},
	}
}

func (p *Provider) ID() string   { return "strava" }
func (p *Provider) Name() string { return "Strava" }

func (p *Provider) AuthURL(state, _ string) string {
	return p.oauth.AuthCodeURL(state, oauth2.SetAuthURLParam("approval_prompt", "auto"))
}

func (p *Provider) Exchange(ctx context.Context, code, _ string) (connections.Grant, error) {
	token, err := p.oauth.Exchange(context.WithValue(ctx, oauth2.HTTPClient, p.http), code)
	if err != nil {
		return connections.Grant{}, fmt.Errorf("exchange code: %w", err)
	}
	return grant(token), nil
}

func (p *Provider) Refresh(ctx context.Context, refreshToken string) (connections.Grant, error) {
	source := p.oauth.TokenSource(context.WithValue(ctx, oauth2.HTTPClient, p.http), &oauth2.Token{RefreshToken: refreshToken})
	token, err := source.Token()
	if retrieve, ok := errors.AsType[*oauth2.RetrieveError](err); ok && retrieve.Response != nil &&
		(retrieve.Response.StatusCode == http.StatusBadRequest || retrieve.Response.StatusCode == http.StatusUnauthorized) {
		return connections.Grant{}, connections.ErrGrantRevoked
	}
	if err != nil {
		return connections.Grant{}, fmt.Errorf("refresh token: %w", err)
	}
	return grant(token), nil
}

func grant(token *oauth2.Token) connections.Grant {
	g := connections.Grant{AccessToken: token.AccessToken, RefreshToken: token.RefreshToken, Scopes: Scopes}
	if !token.Expiry.IsZero() {
		expiry := token.Expiry
		g.ExpiresAt = &expiry
	}
	if athlete, ok := token.Extra("athlete").(map[string]any); ok {
		if id, ok := athlete["id"].(float64); ok {
			g.ExternalAccountID = strconv.FormatInt(int64(id), 10)
		}
	}
	return g
}

func (p *Provider) Revoke(ctx context.Context, token string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.deauthURL, strings.NewReader(url.Values{"access_token": {token}}.Encode()))
	if err != nil {
		return fmt.Errorf("build deauthorize request: %w", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := p.http.Do(req)
	if err != nil {
		return fmt.Errorf("deauthorize: %w", err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK && res.StatusCode != http.StatusUnauthorized {
		return fmt.Errorf("deauthorize: status %d", res.StatusCode)
	}
	return nil
}
