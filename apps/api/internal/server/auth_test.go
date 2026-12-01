package server_test

import (
	"aorta/internal/auth"
	"net/http"
	"testing"
)

func (b *browser) oauth(intent, code string) string {
	b.h.t.Helper()
	path := "/api/auth/oauth/google/start"
	if intent != "" {
		path += "?intent=" + intent
	}
	start := b.do(http.MethodGet, path, nil).expect(http.StatusFound)
	state := queryParam(b.h.t, start.Header().Get("Location"), "state")
	return b.do(http.MethodGet, "/api/auth/oauth/google/callback?state="+state+"&code="+code, nil).expect(http.StatusFound).Header().Get("Location")
}

func TestPasswordAccount(t *testing.T) {
	h := newHarness(t)
	old := h.browser()
	old.signUpWithPassword("ada@example.com", "correct horse battery")
	if me := old.me(); me["email_verified"] != true || me["onboarded"] != false {
		t.Fatalf("sign-up must verify the email and leave onboarding to do: %v", me)
	}
	goals := map[string]any{"sleep_minutes": 450, "bedtime": "22:30", "steps": 9000, "zone_minutes": 30}
	old.do(http.MethodPut, "/api/me/onboarding", map[string]any{"display_name": "Ada", "birth_date": "2030-01-01", "goals": goals}).expect(http.StatusBadRequest)
	old.do(http.MethodPut, "/api/me/onboarding", map[string]any{"display_name": "Ada", "birth_date": "1990-05-12", "goals": goals, "dashboard": []map[string]string{{"kind": "sleep", "size": "x"}}}).expect(http.StatusBadRequest)
	old.do(http.MethodPut, "/api/me/onboarding", map[string]any{"display_name": "Ada", "birth_date": "1990-05-12", "sex": "female", "goals": goals, "dashboard": []map[string]string{{"kind": "sleep", "size": "m"}}}).expect(http.StatusOK)
	if me := old.me(); me["onboarded"] != true || me["birth_date"] != "1990-05-12" || me["goals"].(map[string]any)["bedtime"] != "22:30" {
		t.Fatalf("onboarding must be saved: %v", me)
	}
	old.do(http.MethodPut, "/api/me/goals", map[string]any{"sleep_minutes": 120, "steps": 9000, "zone_minutes": 30}).expect(http.StatusBadRequest)
	old.do(http.MethodPut, "/api/me/goals", map[string]any{"sleep_minutes": 510, "steps": 12000, "zone_minutes": 40}).expect(http.StatusOK)
	if goals := old.me()["goals"].(map[string]any); goals["steps"] != float64(12000) || goals["bedtime"] != nil {
		t.Fatalf("goals must be updated: %v", goals)
	}
	if board := old.me()["dashboard"].([]any); len(board) != 1 || board[0].(map[string]any)["kind"] != "sleep" {
		t.Fatalf("the dashboard picked during onboarding must be saved: %v", board)
	}
	old.do(http.MethodPut, "/api/me/dashboard", map[string]any{"widgets": []map[string]string{{"kind": "sleep", "size": "m"}, {"kind": "sleep", "size": "s"}}}).expect(http.StatusBadRequest)
	old.do(http.MethodPut, "/api/me/dashboard", map[string]any{"widgets": []map[string]string{{"kind": "weather", "size": "m"}}}).expect(http.StatusBadRequest)
	old.do(http.MethodPut, "/api/me/dashboard", map[string]any{"widgets": []map[string]string{{"kind": "stress", "size": "l"}, {"kind": "hrv", "size": "s"}}}).expect(http.StatusOK)
	if board := old.me()["dashboard"].([]any); len(board) != 2 || board[0].(map[string]any)["kind"] != "stress" || board[1].(map[string]any)["size"] != "s" {
		t.Fatalf("the dashboard must be saved in order: %v", board)
	}

	b := h.browser()
	b.do(http.MethodPost, "/api/auth/password/login", map[string]string{"email": "ada@example.com", "password": "wrong password!"}).expect(http.StatusUnauthorized)
	b.do(http.MethodPost, "/api/auth/password/forgot", map[string]string{"email": "ada@example.com"}).expect(http.StatusAccepted)
	code := h.mail.lastCode(t, "ada@example.com")
	b.do(http.MethodPost, "/api/auth/password/reset", map[string]string{"email": "ada@example.com", "code": code, "password": "a brand new password"}).expect(http.StatusOK)

	b.me()
	old.do(http.MethodGet, "/api/me", nil).expect(http.StatusUnauthorized)
	h.browser().do(http.MethodPost, "/api/auth/password/login", map[string]string{"email": "ada@example.com", "password": "a brand new password"}).expect(http.StatusOK)
}

func TestGoogleSignIn(t *testing.T) {
	h := newHarness(t)
	owner := h.browser()
	owner.signUpWithPassword("ada@example.com", "correct horse battery")
	h.google.profiles["verified"] = auth.ExternalProfile{Subject: "g-ada", Email: "ada@example.com", EmailVerified: true}
	h.google.profiles["unverified"] = auth.ExternalProfile{Subject: "g-x", Email: "x@example.com"}

	b := h.browser()
	if loc := b.oauth("", "verified"); loc != appURL+"/app/" {
		t.Fatalf("unexpected redirect %s", loc)
	}
	if b.me()["id"] != owner.me()["id"] {
		t.Fatal("a verified Google email must land in the existing account")
	}
	if loc := h.browser().oauth("", "unverified"); loc != appURL+"/app/?auth_error=email_unverified" {
		t.Fatalf("unexpected redirect %s", loc)
	}
}

func TestSessionsAndCrossSite(t *testing.T) {
	h := newHarness(t)
	b := h.browser()
	b.signUpWithPassword("ada@example.com", "correct horse battery")

	b.origin = "https://evil.test"
	b.do(http.MethodPatch, "/api/me", map[string]string{"display_name": "pwned"}).expect(http.StatusForbidden)

	native := h.browser()
	var out struct {
		Token string `json:"token"`
	}
	native.do(http.MethodPost, "/api/auth/password/login", map[string]string{"email": "ada@example.com", "password": "correct horse battery", "client": "native"}).expect(http.StatusOK).decode(&out)
	native.origin, native.bearer = "", out.Token
	native.do(http.MethodPatch, "/api/me", map[string]string{"locale": "en"}).expect(http.StatusOK)
}

func TestPasskeySignUpNeedsTheEmailCode(t *testing.T) {
	h := newHarness(t)
	b := h.browser()
	b.do(http.MethodPost, "/api/auth/passkey/register", map[string]string{"email": "pk@example.com"}).expect(http.StatusAccepted)
	b.do(http.MethodPost, "/api/auth/passkey/register/verify", map[string]string{"email": "pk@example.com", "code": "999999"}).expect(http.StatusBadRequest)

	var out struct {
		FlowID string `json:"flow_id"`
	}
	code := h.mail.lastCode(t, "pk@example.com")
	b.do(http.MethodPost, "/api/auth/passkey/register/verify", map[string]string{"email": "pk@example.com", "code": code}).expect(http.StatusOK).decode(&out)
	b.do(http.MethodPost, "/api/auth/passkey/register/finish?flow_id="+out.FlowID, []byte(`{"id":"forged"}`)).expect(http.StatusBadRequest)
	if h.scalar(`SELECT count(*) FROM users`) != int64(0) {
		t.Fatal("a forged attestation must not create an account")
	}
}
