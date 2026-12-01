package strava

import (
	"aorta/internal/connections"
	"aorta/internal/health"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestPullAndRoute(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer good" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		switch {
		case r.URL.Path == "/athlete/activities" && r.URL.Query().Get("page") == "1":
			_, _ = w.Write([]byte(`[
			 {"id": 11, "name": "Footing du midi", "sport_type": "Run", "start_date": "2026-11-30T11:16:40Z", "elapsed_time": 1800, "moving_time": 1642,
			  "distance": 5188.1, "total_elevation_gain": 36, "average_heartrate": 163, "max_heartrate": 181, "start_latlng": [48.84, 2.36], "map": {"summary_polyline": "abc"}},
			 {"id": 12, "name": "Padel", "sport_type": "Padel", "start_date": "2026-11-29T18:00:00Z", "elapsed_time": 3600, "moving_time": 3500,
			  "distance": 0, "start_latlng": [], "manual": true, "kilojoules": 410}
			]`))
		case r.URL.Path == "/activities/11":
			_, _ = w.Write([]byte(`{"sport_type": "Run", "average_cadence": 85, "suffer_score": 64, "perceived_exertion": 7, "description": " Fractionné ",
			 "gear": {"name": "Pegasus 41", "distance": 412345}, "splits_metric": [{"distance": 1000, "moving_time": 312}, {"distance": 188, "moving_time": 88}],
			 "best_efforts": [{"name": "1K", "distance": 1000, "moving_time": 284, "elapsed_time": 284, "pr_rank": 2}, {"name": "400m", "distance": 400, "moving_time": 110, "elapsed_time": 110, "pr_rank": null}]}`))
		case r.URL.Path == "/activities/11/streams":
			_, _ = w.Write([]byte(`{"time": {"data": [0, 60, 120]}, "latlng": {"data": [[48.8432, 2.365], [48.85, 2.36], [48.856, 2.352]]},
			 "distance": {"data": [0, 250, 500]}, "heartrate": {"data": [110, 150, 160]}, "altitude": {"data": [34, 36, 33]}, "cadence": {"data": [80, 84, 86]}}`))
		case r.URL.Path == "/activities/12":
			_, _ = w.Write([]byte(`{"sport_type": "Padel"}`))
		case r.URL.Path == "/activities/12/streams":
			w.WriteHeader(http.StatusNotFound)
		default:
			_, _ = w.Write([]byte(`[]`))
		}
	}))
	defer srv.Close()
	p := New(Config{ClientID: "c", ClientSecret: "s", APIBase: srv.URL, RetryDelay: time.Millisecond})
	paris, _ := time.LoadLocation("Europe/Paris")
	window := health.Window{Days: 10, Location: paris, Now: time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)}

	pull, err := p.Pull(context.Background(), "good", window)
	if err != nil {
		t.Fatal(err)
	}
	ws := pull.Batch.Workouts
	if len(ws) != 2 {
		t.Fatalf("expected 2 workouts, got %d", len(ws))
	}
	run, padel := ws[0], ws[1]
	if run.ExternalID != "strava:11" || *run.ActivityType != "RUNNING" || !run.HasGPS || *run.DistanceM != 5188.1 || *run.ActiveSeconds != 1642 ||
		run.End.Sub(run.Start) != 30*time.Minute || *run.DisplayName != "Footing du midi" {
		t.Fatalf("unexpected run: %+v", run)
	}
	if *padel.ActivityType != "RACKET_SPORTS" || padel.HasGPS || padel.DistanceM != nil || padel.Kcal == nil {
		t.Fatalf("unexpected padel: %+v", padel)
	}

	route, err := p.Route(context.Background(), "good", "strava:11")
	if err != nil || route.Polyline == "" || len(route.Samples.Seconds) != 3 || *route.Samples.HeartRate[2] != 160 || route.Samples.Seconds[2] != 120 {
		t.Fatalf("unexpected route: %+v, %v", route, err)
	}
	e := route.Extras
	if *e.AvgCadence != 170 || *e.RelativeEffort != 64 || *e.PerceivedExertion != 7 || *e.Description != "Fractionné" ||
		e.Gear.Name != "Pegasus 41" || e.Gear.DistanceKm != 412.3 || len(e.BestEfforts) != 2 || *e.BestEfforts[0].PRRank != 2 {
		t.Fatalf("unexpected extras: %+v", e)
	}
	if len(route.Splits) != 2 || route.Splits[0].ActiveSeconds != 312 || *route.Samples.Cadence[2] != 172 {
		t.Fatalf("splits and cadence in steps per minute expected: %+v %v", route.Splits, route.Samples.Cadence)
	}
	_, err = p.Route(context.Background(), "good", "strava:12")
	if !errors.Is(err, connections.ErrNoRoute) {
		t.Fatalf("an activity without streams has no route, got %v", err)
	}
	_, err = p.Pull(context.Background(), "revoked", window)
	if !errors.Is(err, connections.ErrGrantRevoked) {
		t.Fatalf("a 401 means the athlete revoked access, got %v", err)
	}
}

func TestAuthURL(t *testing.T) {
	p := New(Config{ClientID: "123", ClientSecret: "s", RedirectURL: "https://aorta.example/api/connections/strava/callback"})
	u := p.AuthURL("state1", "verifier")
	for _, want := range []string{"client_id=123", "scope=read%2Cactivity%3Aread_all", "state=state1", "approval_prompt=auto", "response_type=code"} {
		if !strings.Contains(u, want) {
			t.Fatalf("auth url %q misses %q", u, want)
		}
	}
	if strings.Contains(u, "code_challenge") {
		t.Fatalf("strava does not support PKCE, got %q", u)
	}
}
