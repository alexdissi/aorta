package server_test

import (
	"aorta/internal/app"
	"aorta/internal/auth"
	"aorta/internal/connections/googlehealth"
	"aorta/internal/platform/database"
	"aorta/internal/platform/database/dbtest"
	"aorta/internal/platform/mail"
	"aorta/internal/server"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/labstack/echo/v5"
	"golang.org/x/oauth2"
)

const appURL = "http://localhost:8091"

type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *clock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

type mailbox struct {
	mu   sync.Mutex
	sent []mail.Message
}

func (m *mailbox) Send(_ context.Context, msg mail.Message) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.sent = append(m.sent, msg)
	return nil
}

var codePattern = regexp.MustCompile(`\b\d{6}\b`)

func (m *mailbox) lastCode(t *testing.T, to string) string {
	t.Helper()
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := len(m.sent) - 1; i >= 0; i-- {
		if m.sent[i].To == to {
			if code := codePattern.FindString(m.sent[i].Text); code != "" {
				return code
			}
		}
	}
	t.Fatalf("no code sent to %s", to)
	return ""
}

type fakeOAuth struct {
	profiles map[string]auth.ExternalProfile
}

func (f *fakeOAuth) Name() string { return "google" }

func (f *fakeOAuth) AuthURL(state, _ string) string {
	return "https://accounts.test/auth?state=" + url.QueryEscape(state)
}

func (f *fakeOAuth) Profile(_ context.Context, code, _ string) (auth.ExternalProfile, error) {
	return f.profiles[code], nil
}

type harness struct {
	t      *testing.T
	e      *echo.Echo
	db     *database.DB
	clock  *clock
	mail   *mailbox
	google *fakeOAuth
	health *fakeGoogle
}

func newHarness(t *testing.T) *harness {
	t.Helper()
	db := dbtest.New(t)
	h := &harness{
		t:      t,
		db:     db,
		clock:  &clock{t: time.Now().UTC().Truncate(time.Microsecond)},
		mail:   &mailbox{},
		google: &fakeOAuth{profiles: map[string]auth.ExternalProfile{}},
	}
	h.health = newFakeGoogle(t, h.clock.Now)
	cfg := app.Config{AppURL: appURL, Secret: bytes.Repeat([]byte("k"), 32)}
	a, err := app.New(cfg, db, slog.New(slog.NewTextHandler(io.Discard, nil)), &app.Overrides{
		Now:             h.clock.Now,
		Mail:            h.mail,
		SignInProviders: []auth.OAuthProvider{h.google},
		HealthProviders: []app.HealthProvider{googlehealth.New(googlehealth.Config{
			ClientID:     "client",
			ClientSecret: "secret",
			RedirectURL:  appURL + "/api/connections/google_health/callback",
			Endpoint:     oauth2.Endpoint{AuthURL: h.health.server.URL + "/auth", TokenURL: h.health.server.URL + "/token", AuthStyle: oauth2.AuthStyleInParams},
			RevokeURL:    h.health.server.URL + "/revoke",
			APIBase:      h.health.server.URL + "/v4/users/me",
			RetryDelay:   time.Millisecond,
		})},
		SyncInline: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	h.e = server.Routes(a)
	return h
}

type browser struct {
	h       *harness
	cookies map[string]*http.Cookie
	bearer  string
	origin  string
	ip      string
}

var nextIP atomic.Int32

func (h *harness) browser() *browser {
	n := nextIP.Add(1)
	return &browser{h: h, cookies: map[string]*http.Cookie{}, origin: appURL, ip: fmt.Sprintf("203.0.%d.%d", n/250, n%250+1)}
}

type plainText string

type response struct {
	*httptest.ResponseRecorder
	t *testing.T
}

func (r response) decode(v any) {
	r.t.Helper()
	err := json.Unmarshal(r.Body.Bytes(), v)
	if err != nil {
		r.t.Fatalf("decode %q: %v", r.Body.String(), err)
	}
}

func (r response) expect(status int) response {
	r.t.Helper()
	if r.Code != status {
		r.t.Fatalf("expected %d, got %d: %s", status, r.Code, r.Body.String())
	}
	return r
}

func (b *browser) do(method, path string, body any) response {
	b.h.t.Helper()
	var reader io.Reader
	if text, ok := body.(plainText); ok {
		reader = strings.NewReader(string(text))
	} else if raw, ok := body.([]byte); ok {
		reader = bytes.NewReader(raw)
	} else if body != nil {
		raw, _ := json.Marshal(body)
		reader = bytes.NewReader(raw)
	}
	req := httptest.NewRequest(method, path, reader)
	req.RemoteAddr = "127.0.0.1:41000"
	req.Header.Set("X-Forwarded-For", b.ip)
	if _, text := body.(plainText); text {
		req.Header.Set("Content-Type", "text/plain")
	} else if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if b.origin != "" && method != http.MethodGet {
		req.Header.Set("Origin", b.origin)
	}
	if b.bearer != "" {
		req.Header.Set("Authorization", "Bearer "+b.bearer)
	}
	for _, c := range b.cookies {
		req.AddCookie(c)
	}
	rec := httptest.NewRecorder()
	b.h.e.ServeHTTP(rec, req)
	for _, c := range rec.Result().Cookies() {
		if c.MaxAge < 0 {
			delete(b.cookies, c.Name)
		} else {
			b.cookies[c.Name] = c
		}
	}
	return response{rec, b.h.t}
}

func (b *browser) signUpWithPassword(email, password string) {
	b.h.t.Helper()
	var flow struct {
		FlowID string `json:"flow_id"`
	}
	b.do(http.MethodPost, "/api/auth/password/register", map[string]string{"email": email, "password": password, "display_name": "Ada"}).expect(http.StatusAccepted).decode(&flow)
	code := b.h.mail.lastCode(b.h.t, email)
	b.do(http.MethodPost, "/api/auth/password/register/verify", map[string]string{"flow_id": flow.FlowID, "email": email, "code": code}).expect(http.StatusOK)
}

func (b *browser) me() map[string]any {
	b.h.t.Helper()
	var me map[string]any
	b.do(http.MethodGet, "/api/me", nil).expect(http.StatusOK).decode(&me)
	return me
}

func (h *harness) scalar(query string, args ...any) any {
	h.t.Helper()
	var v any
	err := h.db.Pool().QueryRow(context.Background(), query, args...).Scan(&v)
	if err != nil {
		h.t.Fatalf("query %q: %v", query, err)
	}
	return v
}

func queryParam(t *testing.T, location, key string) string {
	t.Helper()
	u, err := url.Parse(location)
	if err != nil {
		t.Fatal(err)
	}
	return u.Query().Get(key)
}
