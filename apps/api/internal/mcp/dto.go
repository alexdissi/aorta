package mcp

import (
	"time"
	"uuid"
)

type RegisterInput struct {
	ClientName   string   `json:"client_name"`
	RedirectURIs []string `json:"redirect_uris"`
}

type RegisterOutput struct {
	ClientID                string   `json:"client_id"`
	ClientName              string   `json:"client_name"`
	RedirectURIs            []string `json:"redirect_uris"`
	ClientIDIssuedAt        int64    `json:"client_id_issued_at"`
	GrantTypes              []string `json:"grant_types"`
	ResponseTypes           []string `json:"response_types"`
	TokenEndpointAuthMethod string   `json:"token_endpoint_auth_method"`
}

type AuthorizeInput struct {
	ResponseType        string
	ClientID            string
	RedirectURI         string
	State               string
	CodeChallenge       string
	CodeChallengeMethod string
}

type TokenInput struct {
	GrantType    string
	Code         string
	RedirectURI  string
	ClientID     string
	CodeVerifier string
	RefreshToken string
}

type TokenOutput struct {
	AccessToken  string `json:"access_token"`
	TokenType    string `json:"token_type"`
	ExpiresIn    int    `json:"expires_in"`
	RefreshToken string `json:"refresh_token"`
	Scope        string `json:"scope"`
}

type OAuthError struct {
	Error       string `json:"error"`
	Description string `json:"error_description,omitempty"`
}

type ConsentOutput struct {
	ClientName   string `json:"client_name"`
	RedirectHost string `json:"redirect_host"`
	Verified     bool   `json:"verified"`
}

type RedirectOutput struct {
	RedirectURL string `json:"redirect_url"`
}

type ConnectionOutput struct {
	ID         uuid.UUID  `json:"id"`
	ClientName string     `json:"client_name"`
	CreatedAt  time.Time  `json:"created_at"`
	LastUsedAt *time.Time `json:"last_used_at"`
}

type ServerOutput struct {
	URL         string             `json:"url"`
	Connections []ConnectionOutput `json:"connections"`
}
