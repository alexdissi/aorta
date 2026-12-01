package server_test

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

type aiClient struct {
	h        *harness
	ip       string
	id       string
	redirect string
	verifier string
}

func (a *aiClient) request(method, path, contentType, body, bearer string) response {
	a.h.t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.RemoteAddr = "127.0.0.1:41000"
	req.Header.Set("X-Forwarded-For", a.ip)
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	rec := httptest.NewRecorder()
	a.h.e.ServeHTTP(rec, req)
	return response{rec, a.h.t}
}

func (a *aiClient) token(form url.Values) response {
	return a.request(http.MethodPost, "/api/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
}

type rpcResult struct {
	Result struct {
		Tools   []struct{ Name string } `json:"tools"`
		Content []struct{ Text string } `json:"content"`
		IsError bool                    `json:"isError"`
		Version string                  `json:"protocolVersion"`
	} `json:"result"`
	Error *struct{ Message string } `json:"error"`
}

func (a *aiClient) call(access, method string, params any) rpcResult {
	a.h.t.Helper()
	body, _ := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
	var out rpcResult
	a.request(http.MethodPost, "/api/mcp", "application/json", string(body), access).expect(http.StatusOK).decode(&out)
	return out
}

func TestMCPConnectFlow(t *testing.T) {
	h := newHarness(t)
	user := h.browser()
	user.signUpWithPassword("ada@example.com", "correct horse battery")
	user.connectHealth("one")
	ai := &aiClient{h: h, ip: "198.51.100.7", redirect: "https://claude.ai/api/mcp/auth_callback", verifier: strings.Repeat("v", 64)}

	unauth := ai.request(http.MethodPost, "/api/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"initialize"}`, "")
	unauth.expect(http.StatusUnauthorized)
	if !strings.Contains(unauth.Header().Get("WWW-Authenticate"), "/.well-known/oauth-protected-resource") {
		t.Fatalf("a missing token must point to the resource metadata: %q", unauth.Header().Get("WWW-Authenticate"))
	}
	var resource struct {
		Resource string   `json:"resource"`
		Servers  []string `json:"authorization_servers"`
	}
	ai.request(http.MethodGet, "/.well-known/oauth-protected-resource", "", "", "").expect(http.StatusOK).decode(&resource)
	if resource.Resource != appURL+"/api/mcp" || resource.Servers[0] != appURL+"/api" {
		t.Fatalf("unexpected resource metadata: %+v", resource)
	}
	var server struct {
		Issuer       string `json:"issuer"`
		Registration string `json:"registration_endpoint"`
	}
	ai.request(http.MethodGet, "/.well-known/oauth-authorization-server/api", "", "", "").expect(http.StatusOK).decode(&server)
	if server.Issuer != appURL+"/api" || server.Registration != appURL+"/api/oauth/register" {
		t.Fatalf("unexpected server metadata: %+v", server)
	}

	var registered struct {
		ClientID string `json:"client_id"`
	}
	ai.request(http.MethodPost, "/api/oauth/register", "application/json",
		`{"client_name":"Claude","redirect_uris":["`+ai.redirect+`"]}`, "").expect(http.StatusCreated).decode(&registered)
	ai.id = registered.ClientID
	ai.request(http.MethodPost, "/api/oauth/register", "application/json", `{"client_name":"x","redirect_uris":["http://evil.example/cb"]}`, "").
		expect(http.StatusBadRequest)

	sum := sha256.Sum256([]byte(ai.verifier))
	authorize := ai.request(http.MethodGet, "/api/oauth/authorize?"+url.Values{
		"response_type": {"code"}, "client_id": {ai.id}, "redirect_uri": {ai.redirect}, "state": {"xyz"},
		"code_challenge": {base64.RawURLEncoding.EncodeToString(sum[:])}, "code_challenge_method": {"S256"},
	}.Encode(), "", "", "").expect(http.StatusFound)
	consent := authorize.Header().Get("Location")
	if !strings.HasPrefix(consent, appURL+"/app/oauth/consent?request=") {
		t.Fatalf("authorize must send the user to the consent page, got %q", consent)
	}
	requestID := queryParam(t, consent, "request")

	var view struct {
		ClientName string `json:"client_name"`
		Verified   bool   `json:"verified"`
	}
	user.do(http.MethodGet, "/api/oauth/requests/"+requestID, nil).expect(http.StatusOK).decode(&view)
	if view.ClientName != "Claude" || !view.Verified {
		t.Fatalf("the consent page must show a verified Claude: %+v", view)
	}
	intruder := h.browser()
	intruder.signUpWithPassword("eve@example.com", "correct horse battery")
	intruder.do(http.MethodGet, "/api/oauth/requests/"+requestID, nil).expect(http.StatusNotFound)

	var approved struct {
		RedirectURL string `json:"redirect_url"`
	}
	user.do(http.MethodPost, "/api/oauth/requests/"+requestID+"/approve", nil).expect(http.StatusOK).decode(&approved)
	if queryParam(t, approved.RedirectURL, "state") != "xyz" || queryParam(t, approved.RedirectURL, "iss") != appURL+"/api" {
		t.Fatalf("approval must return state and iss: %q", approved.RedirectURL)
	}
	code := queryParam(t, approved.RedirectURL, "code")

	ai.token(url.Values{"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {ai.redirect}, "client_id": {ai.id}, "code_verifier": {strings.Repeat("w", 64)}}).
		expect(http.StatusBadRequest)
	var tokens struct {
		AccessToken  string `json:"access_token"`
		RefreshToken string `json:"refresh_token"`
	}
	user2code := approveAgain(t, ai, user)
	ai.token(url.Values{"grant_type": {"authorization_code"}, "code": {user2code}, "redirect_uri": {ai.redirect}, "client_id": {ai.id}, "code_verifier": {ai.verifier}}).
		expect(http.StatusOK).decode(&tokens)

	init := ai.call(tokens.AccessToken, "initialize", map[string]any{"protocolVersion": "2025-06-18"})
	if init.Result.Version != "2025-06-18" {
		t.Fatalf("initialize must echo a supported version: %+v", init)
	}
	if list := ai.call(tokens.AccessToken, "tools/list", nil); len(list.Result.Tools) != 8 {
		t.Fatalf("expected 8 tools, got %+v", list.Result.Tools)
	}
	today := ai.call(tokens.AccessToken, "tools/call", map[string]any{"name": "get_today"})
	if today.Result.IsError || !strings.Contains(today.Result.Content[0].Text, `"recovery"`) {
		t.Fatalf("get_today must return scores: %+v", today)
	}
	sleep := ai.call(tokens.AccessToken, "tools/call", map[string]any{"name": "get_sleep", "arguments": map[string]any{"days": 14}})
	if sleep.Result.IsError || !strings.Contains(sleep.Result.Content[0].Text, `"nights"`) {
		t.Fatalf("get_sleep must return nights: %+v", sleep)
	}
	bad := ai.call(tokens.AccessToken, "tools/call", map[string]any{"name": "get_sleep", "arguments": map[string]any{"days": 5}})
	if !bad.Result.IsError || !strings.Contains(bad.Result.Content[0].Text, "days must be one of") {
		t.Fatalf("a bad period must be explained to the model: %+v", bad)
	}
	list := ai.call(tokens.AccessToken, "tools/call", map[string]any{"name": "list_workouts", "arguments": map[string]any{"days": 30}})
	var workouts struct {
		Workouts []struct {
			ID string `json:"workout_id"`
		} `json:"workouts"`
	}
	_ = json.Unmarshal([]byte(list.Result.Content[0].Text), &workouts)
	if len(workouts.Workouts) != 1 {
		t.Fatalf("list_workouts must list the run: %s", list.Result.Content[0].Text)
	}
	detail := ai.call(tokens.AccessToken, "tools/call", map[string]any{"name": "get_workout", "arguments": map[string]any{"workout_id": workouts.Workouts[0].ID}})
	if detail.Result.IsError || !strings.Contains(detail.Result.Content[0].Text, `"splits"`) || strings.Contains(detail.Result.Content[0].Text, "48.8") {
		t.Fatalf("get_workout must return splits and never coordinates: %s", detail.Result.Content[0].Text)
	}

	var connections struct {
		URL         string `json:"url"`
		Connections []struct {
			ID         string `json:"id"`
			ClientName string `json:"client_name"`
		} `json:"connections"`
	}
	user.do(http.MethodGet, "/api/ai", nil).expect(http.StatusOK).decode(&connections)
	if connections.URL != appURL+"/api/mcp" || len(connections.Connections) != 1 || connections.Connections[0].ClientName != "Claude" {
		t.Fatalf("the connection must be listed once: %+v", connections)
	}

	var refreshed struct {
		AccessToken string `json:"access_token"`
	}
	ai.token(url.Values{"grant_type": {"refresh_token"}, "refresh_token": {tokens.RefreshToken}, "client_id": {ai.id}}).expect(http.StatusOK).decode(&refreshed)
	ai.token(url.Values{"grant_type": {"refresh_token"}, "refresh_token": {tokens.RefreshToken}, "client_id": {ai.id}}).expect(http.StatusBadRequest)
	ai.request(http.MethodPost, "/api/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"ping"}`, refreshed.AccessToken).
		expect(http.StatusUnauthorized)

	user.do(http.MethodGet, "/api/ai", nil).expect(http.StatusOK).decode(&connections)
	if len(connections.Connections) != 0 {
		t.Fatalf("a replayed refresh token must end the connection: %+v", connections)
	}
}

func approveAgain(t *testing.T, ai *aiClient, user *browser) string {
	t.Helper()
	sum := sha256.Sum256([]byte(ai.verifier))
	authorize := ai.request(http.MethodGet, "/api/oauth/authorize?"+url.Values{
		"response_type": {"code"}, "client_id": {ai.id}, "redirect_uri": {ai.redirect}, "state": {"abc"},
		"code_challenge": {base64.RawURLEncoding.EncodeToString(sum[:])}, "code_challenge_method": {"S256"},
	}.Encode(), "", "", "").expect(http.StatusFound)
	requestID := queryParam(t, authorize.Header().Get("Location"), "request")
	user.do(http.MethodGet, "/api/oauth/requests/"+requestID, nil).expect(http.StatusOK)
	var approved struct {
		RedirectURL string `json:"redirect_url"`
	}
	user.do(http.MethodPost, "/api/oauth/requests/"+requestID+"/approve", nil).expect(http.StatusOK).decode(&approved)
	return queryParam(t, approved.RedirectURL, "code")
}

func TestMCPDisconnect(t *testing.T) {
	h := newHarness(t)
	user := h.browser()
	user.signUpWithPassword("ada@example.com", "correct horse battery")
	ai := &aiClient{h: h, ip: "198.51.100.8", redirect: "https://chatgpt.com/connector_platform_oauth_redirect", verifier: strings.Repeat("q", 50)}
	var registered struct {
		ClientID string `json:"client_id"`
	}
	ai.request(http.MethodPost, "/api/oauth/register", "application/json", `{"client_name":"ChatGPT","redirect_uris":["`+ai.redirect+`"]}`, "").
		expect(http.StatusCreated).decode(&registered)
	ai.id = registered.ClientID
	code := approveAgain(t, ai, user)
	var tokens struct {
		AccessToken string `json:"access_token"`
	}
	ai.token(url.Values{"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {ai.redirect}, "client_id": {ai.id}, "code_verifier": {ai.verifier}}).
		expect(http.StatusOK).decode(&tokens)
	var connections struct {
		Connections []struct {
			ID string `json:"id"`
		} `json:"connections"`
	}
	user.do(http.MethodGet, "/api/ai", nil).expect(http.StatusOK).decode(&connections)
	user.do(http.MethodDelete, "/api/ai/connections/"+connections.Connections[0].ID, nil).expect(http.StatusNoContent)
	ai.request(http.MethodPost, "/api/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"ping"}`, tokens.AccessToken).
		expect(http.StatusUnauthorized)
	user.do(http.MethodDelete, "/api/ai/connections/"+connections.Connections[0].ID, nil).expect(http.StatusNotFound)
}
