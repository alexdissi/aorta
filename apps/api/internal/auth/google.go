package auth

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"golang.org/x/oauth2"
	"golang.org/x/oauth2/google"
)

const googleUserInfoURL = "https://openidconnect.googleapis.com/v1/userinfo"

type Google struct {
	cfg         *oauth2.Config
	client      *http.Client
	userInfoURL string
}

func NewGoogle(clientID, clientSecret, redirectURL string) *Google {
	return &Google{
		cfg: &oauth2.Config{
			ClientID:     clientID,
			ClientSecret: clientSecret,
			RedirectURL:  redirectURL,
			Scopes:       []string{"openid", "email", "profile"},
			Endpoint:     google.Endpoint,
		},
		client:      &http.Client{Timeout: 10 * time.Second},
		userInfoURL: googleUserInfoURL,
	}
}

func (g *Google) Name() string { return string(MethodGoogle) }

func (g *Google) AuthURL(state, verifier string) string {
	return g.cfg.AuthCodeURL(state, oauth2.S256ChallengeOption(verifier), oauth2.SetAuthURLParam("prompt", "select_account"))
}

func (g *Google) Profile(ctx context.Context, code, verifier string) (ExternalProfile, error) {
	ctx = context.WithValue(ctx, oauth2.HTTPClient, g.client)
	token, err := g.cfg.Exchange(ctx, code, oauth2.VerifierOption(verifier))
	if err != nil {
		return ExternalProfile{}, fmt.Errorf("exchange code: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, g.userInfoURL, nil)
	if err != nil {
		return ExternalProfile{}, fmt.Errorf("build userinfo request: %w", err)
	}
	token.SetAuthHeader(req)
	res, err := g.client.Do(req)
	if err != nil {
		return ExternalProfile{}, fmt.Errorf("fetch userinfo: %w", err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return ExternalProfile{}, fmt.Errorf("fetch userinfo: status %d", res.StatusCode)
	}
	var info struct {
		Sub           string `json:"sub"`
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
		Name          string `json:"name"`
		Picture       string `json:"picture"`
	}
	err = json.NewDecoder(io.LimitReader(res.Body, 1<<16)).Decode(&info)
	if err != nil {
		return ExternalProfile{}, fmt.Errorf("decode userinfo: %w", err)
	}
	picture := info.Picture
	if !strings.HasPrefix(picture, "https://") {
		picture = ""
	}
	return ExternalProfile{Subject: info.Sub, Email: info.Email, EmailVerified: info.EmailVerified, Name: info.Name, AvatarURL: picture}, nil
}
