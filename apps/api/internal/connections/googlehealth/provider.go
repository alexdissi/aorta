package googlehealth

import (
	"aorta/internal/connections"
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"golang.org/x/oauth2"
	"golang.org/x/oauth2/google"
)

var Scopes = []string{
	"https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
	"https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
	"https://www.googleapis.com/auth/googlehealth.sleep.readonly",
	LocationScope,
}

const LocationScope = "https://www.googleapis.com/auth/googlehealth.location.readonly"

type Config struct {
	ClientID     string
	ClientSecret string
	RedirectURL  string
	Endpoint     oauth2.Endpoint
	RevokeURL    string
	APIBase      string
	RetryDelay   time.Duration
	HTTP         *http.Client
}

type Provider struct {
	oauth     *oauth2.Config
	http      *http.Client
	revokeURL string
	api       *client
}

func New(c Config) *Provider {
	if c.Endpoint.TokenURL == "" {
		c.Endpoint = google.Endpoint
	}
	if c.RevokeURL == "" {
		c.RevokeURL = "https://oauth2.googleapis.com/revoke"
	}
	if c.APIBase == "" {
		c.APIBase = "https://health.googleapis.com/v4/users/me"
	}
	if c.RetryDelay == 0 {
		c.RetryDelay = time.Second
	}
	if c.HTTP == nil {
		c.HTTP = &http.Client{Timeout: 30 * time.Second}
	}
	return &Provider{
		oauth: &oauth2.Config{
			ClientID: c.ClientID, ClientSecret: c.ClientSecret, RedirectURL: c.RedirectURL, Scopes: Scopes, Endpoint: c.Endpoint,
		},
		http:      c.HTTP,
		revokeURL: c.RevokeURL,
		api:       &client{base: c.APIBase, http: c.HTTP, retryDelay: c.RetryDelay},
	}
}

func (p *Provider) ID() string   { return "google_health" }
func (p *Provider) Name() string { return "Google Health" }

func (p *Provider) AuthURL(state, verifier string) string {
	return p.oauth.AuthCodeURL(state, oauth2.AccessTypeOffline, oauth2.ApprovalForce, oauth2.S256ChallengeOption(verifier),
		oauth2.SetAuthURLParam("include_granted_scopes", "false"))
}

func (p *Provider) Exchange(ctx context.Context, code, verifier string) (connections.Grant, error) {
	token, err := p.oauth.Exchange(context.WithValue(ctx, oauth2.HTTPClient, p.http), code, oauth2.VerifierOption(verifier))
	if err != nil {
		return connections.Grant{}, fmt.Errorf("exchange code: %w", err)
	}
	return p.grant(token), nil
}

func (p *Provider) Refresh(ctx context.Context, refreshToken string) (connections.Grant, error) {
	source := p.oauth.TokenSource(context.WithValue(ctx, oauth2.HTTPClient, p.http), &oauth2.Token{RefreshToken: refreshToken})
	token, err := source.Token()
	if retrieve, ok := errors.AsType[*oauth2.RetrieveError](err); ok && retrieve.ErrorCode == "invalid_grant" {
		return connections.Grant{}, connections.ErrGrantRevoked
	}
	if err != nil {
		return connections.Grant{}, fmt.Errorf("refresh token: %w", err)
	}
	return p.grant(token), nil
}

func (p *Provider) grant(token *oauth2.Token) connections.Grant {
	g := connections.Grant{AccessToken: token.AccessToken, RefreshToken: token.RefreshToken, Scopes: p.oauth.Scopes}
	if !token.Expiry.IsZero() {
		expiry := token.Expiry
		g.ExpiresAt = &expiry
	}
	if scope, ok := token.Extra("scope").(string); ok && scope != "" {
		g.Scopes = strings.Fields(scope)
	}
	return g
}

func (p *Provider) Revoke(ctx context.Context, token string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.revokeURL, strings.NewReader(url.Values{"token": {token}}.Encode()))
	if err != nil {
		return fmt.Errorf("build revoke request: %w", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := p.http.Do(req)
	if err != nil {
		return fmt.Errorf("revoke token: %w", err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK && res.StatusCode != http.StatusBadRequest {
		return fmt.Errorf("revoke token: status %d", res.StatusCode)
	}
	return nil
}
