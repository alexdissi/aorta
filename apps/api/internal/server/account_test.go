package server_test

import (
	"aorta/internal/auth"
	"context"
	"net/http"
	"strings"
	"testing"
	"time"
)

func (b *browser) connectHealth(code string) {
	b.h.t.Helper()
	start := b.do(http.MethodGet, "/api/connections/google_health/start", nil).expect(http.StatusFound)
	state := queryParam(b.h.t, start.Header().Get("Location"), "state")
	b.do(http.MethodGet, "/api/connections/google_health/callback?state="+state+"&code="+code, nil).expect(http.StatusFound)
}

func TestHealthConnection(t *testing.T) {
	h := newHarness(t)
	b := h.browser()
	b.signUpWithPassword("ada@example.com", "correct horse battery")

	b.connectHealth("one")
	b.connectHealth("two")
	if stored := h.scalar(`SELECT access_token FROM health_connection_secrets`).(string); strings.Contains(stored, "access-two") {
		t.Fatal("tokens must be sealed at rest")
	}
	var list []struct {
		ID string `json:"id"`
	}
	b.do(http.MethodGet, "/api/connections", nil).expect(http.StatusOK).decode(&list)
	if len(list) != 1 {
		t.Fatalf("reconnecting must reuse the connection, got %d", len(list))
	}
	b.do(http.MethodDelete, "/api/connections/"+list[0].ID, nil).expect(http.StatusNoContent)
	if revoked := h.health.revokedTokens(); len(revoked) != 1 || revoked[0] != "refresh-two" {
		t.Fatalf("the grant must be revoked at the provider, got %v", revoked)
	}
}

func TestAccountDeletionErasesEverything(t *testing.T) {
	h := newHarness(t)
	b := h.browser()
	b.signUpWithPassword("ada@example.com", "correct horse battery")
	h.google.profiles["c1"] = auth.ExternalProfile{Subject: "g-ada", Email: "ada@example.com", EmailVerified: true}
	b.oauth("link", "c1")
	b.connectHealth("one")
	userID := b.me()["id"].(string)

	h.clock.Advance(11 * time.Minute)
	b.do(http.MethodDelete, "/api/me", nil).expect(http.StatusForbidden)
	b.do(http.MethodPost, "/api/auth/password/login", map[string]string{"email": "ada@example.com", "password": "correct horse battery"}).expect(http.StatusOK)
	b.do(http.MethodDelete, "/api/me", nil).expect(http.StatusNoContent)

	rows, err := h.db.Pool().Query(context.Background(), `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'goose_db_version'`)
	if err != nil {
		t.Fatal(err)
	}
	var tables []string
	for rows.Next() {
		var name string
		_ = rows.Scan(&name)
		tables = append(tables, name)
	}
	rows.Close()
	for _, table := range tables {
		if n := h.scalar(`SELECT count(*) FROM `+table+` AS t WHERE t::text ILIKE '%' || $1 || '%' OR t::text ILIKE '%ada@example.com%'`, userID); n != int64(0) {
			t.Errorf("table %s still holds %v row(s) about the deleted user", table, n)
		}
	}
}
