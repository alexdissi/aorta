package server_test

import (
	"net/http"
	"strings"
	"testing"
	"time"
	"uuid"
)

type sourceView struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Connection *struct {
		ID           string     `json:"id"`
		Status       string     `json:"status"`
		LastSyncedAt *time.Time `json:"last_synced_at"`
		LastError    *string    `json:"last_error"`
		Backfilled   bool       `json:"backfilled"`
	} `json:"connection"`
}

func (b *browser) source() sourceView {
	b.h.t.Helper()
	var list []sourceView
	b.do(http.MethodGet, "/api/connections/providers", nil).expect(http.StatusOK).decode(&list)
	if len(list) != 1 || list[0].Connection == nil {
		b.h.t.Fatalf("expected one connected source, got %+v", list)
	}
	return list[0]
}

func TestGoogleHealthSync(t *testing.T) {
	h := newHarness(t)
	b := h.browser()
	b.signUpWithPassword("ada@example.com", "correct horse battery")
	b.connectHealth("one")

	src := b.source()
	if src.Connection.LastSyncedAt == nil || !src.Connection.Backfilled || src.Connection.Status != "active" {
		t.Fatalf("connecting must run the first sync: %+v", src.Connection)
	}

	today := h.health.today()
	from := today.AddDate(0, 0, -9).Format(time.DateOnly)
	to := today.Format(time.DateOnly)
	query := "?from=" + from + "&to=" + to

	var days []struct {
		Date        string   `json:"date"`
		Steps       *int     `json:"steps"`
		ZoneMinutes *int     `json:"zone_minutes"`
		RestingHR   *float64 `json:"resting_hr"`
		HrvMs       *float64 `json:"hrv_ms"`
		DistanceM   *float64 `json:"distance_m"`
	}
	b.do(http.MethodGet, "/api/health/days"+query, nil).expect(http.StatusOK).decode(&days)
	if len(days) != 10 {
		t.Fatalf("expected ten days, got %d", len(days))
	}
	last := days[len(days)-1]
	if last.Date != to || last.Steps == nil || *last.Steps != 1200 {
		t.Fatalf("today's steps must be corrected upward from raw points: %+v", last)
	}
	if days[0].RestingHR == nil || days[0].HrvMs == nil || *days[0].ZoneMinutes != 22 || *days[0].DistanceM != 6200 {
		t.Fatalf("daily vitals and roll-ups must be stored: %+v", days[0])
	}

	var nights []struct {
		WakeDay       string `json:"wake_day"`
		MinutesAsleep int    `json:"minutes_asleep"`
		MinutesDeep   int    `json:"minutes_deep"`
		MinutesRem    int    `json:"minutes_rem"`
		Stages        []any  `json:"stages"`
	}
	b.do(http.MethodGet, "/api/health/sleep"+query, nil).expect(http.StatusOK).decode(&nights)
	if len(nights) != 2 || nights[1].WakeDay != to || nights[1].MinutesAsleep != 450 || nights[1].MinutesDeep != 90 || len(nights[1].Stages) != 4 {
		t.Fatalf("both pages of sleep must be stored on their wake day: %+v", nights)
	}

	var workouts []struct {
		ID          string   `json:"id"`
		DisplayName *string  `json:"display_name"`
		DistanceM   *float64 `json:"distance_m"`
	}
	b.do(http.MethodGet, "/api/health/workouts"+query, nil).expect(http.StatusOK).decode(&workouts)
	if len(workouts) != 1 || *workouts[0].DisplayName != "Footing" || *workouts[0].DistanceM != 5800 {
		t.Fatalf("workouts must be stored: %+v", workouts)
	}
	if strings.Contains(workouts[0].ID, "/") {
		t.Fatalf("workout ids must not expose the provider's resource name: %q", workouts[0].ID)
	}

	var detail struct {
		HasGPS     bool     `json:"has_gps"`
		ElevationM *float64 `json:"elevation_gain_m"`
		Splits     []struct {
			ActiveSeconds float64 `json:"active_seconds"`
		} `json:"splits"`
		Zones *struct {
			Vigorous int `json:"vigorous"`
		} `json:"zones"`
		RouteStatus *string `json:"route_status"`
		Route       *struct {
			Polyline string `json:"polyline"`
			Samples  struct {
				Seconds   []int  `json:"t"`
				HeartRate []*int `json:"hr"`
			} `json:"samples"`
		} `json:"route"`
	}
	b.do(http.MethodGet, "/api/health/workouts/"+workouts[0].ID, nil).expect(http.StatusOK).decode(&detail)
	if !detail.HasGPS || detail.ElevationM == nil || len(detail.Splits) != 2 || detail.Zones == nil || detail.Zones.Vigorous != 1380 {
		t.Fatalf("workout detail must carry splits, zones and elevation: %+v", detail)
	}
	if detail.RouteStatus == nil || *detail.RouteStatus != "ready" || detail.Route == nil || detail.Route.Polyline == "" ||
		len(detail.Route.Samples.Seconds) != 3 || *detail.Route.Samples.HeartRate[2] != 160 {
		t.Fatalf("the GPS route must be fetched during sync: %+v", detail.Route)
	}
	b.do(http.MethodGet, "/api/health/workouts/"+uuid.New().String(), nil).expect(http.StatusNotFound)

	var heart struct {
		BPM []int `json:"bpm"`
	}
	b.do(http.MethodGet, "/api/health/heart-rate?date="+to, nil).expect(http.StatusOK).decode(&heart)
	readings := 0
	for _, v := range heart.BPM {
		if v == 72 {
			readings++
		}
	}
	if len(heart.BPM) != 1440 || readings == 0 {
		t.Fatalf("intraday heart rate must be folded per minute, got %d readings", readings)
	}

	var scores []struct {
		Date     string `json:"date"`
		Recovery *int   `json:"recovery"`
		Sleep    *int   `json:"sleep"`
		Effort   *int   `json:"effort"`
	}
	b.do(http.MethodGet, "/api/scores?from="+to+"&to="+to, nil).expect(http.StatusOK).decode(&scores)
	if len(scores) != 1 || scores[0].Recovery == nil || scores[0].Sleep == nil || scores[0].Effort == nil {
		t.Fatalf("today must be scored: %+v", scores)
	}

	var sleep struct {
		GoalMinutes int     `json:"goal_minutes"`
		Debt7       float64 `json:"debt_7"`
		DebtNights  int     `json:"debt_nights"`
		AvgBed      *string `json:"avg_bed"`
		Highlights  []struct {
			Key string `json:"key"`
		} `json:"highlights"`
		Nights []struct {
			Asleep *int `json:"asleep"`
		} `json:"nights"`
	}
	b.do(http.MethodGet, "/api/insights/sleep?days=7", nil).expect(http.StatusOK).decode(&sleep)
	if len(sleep.Nights) != 7 || sleep.DebtNights != 2 || sleep.Debt7 != float64(2*(sleep.GoalMinutes-450)) || sleep.AvgBed == nil || *sleep.AvgBed != "23:00" || len(sleep.Highlights) == 0 || sleep.Highlights[0].Key != "sleep_vs_goal" {
		t.Fatalf("sleep insights must cover the window, the debt and the usual bedtime: %+v", sleep)
	}
	var recovery struct {
		Metrics []struct {
			Key    string   `json:"key"`
			Latest *float64 `json:"latest"`
			Last7  *float64 `json:"last_7"`
		} `json:"metrics"`
	}
	b.do(http.MethodGet, "/api/insights/recovery?days=14", nil).expect(http.StatusOK).decode(&recovery)
	if len(recovery.Metrics) != 5 || recovery.Metrics[0].Key != "hrv" || recovery.Metrics[0].Latest == nil || recovery.Metrics[0].Last7 == nil {
		t.Fatalf("recovery insights must trend each vital: %+v", recovery)
	}
	var activity struct {
		Steps7       *float64 `json:"steps_7"`
		WorkoutCount int      `json:"workout_count"`
		Workouts     []struct {
			Title   *string `json:"title"`
			Minutes int     `json:"minutes"`
		} `json:"workouts"`
	}
	b.do(http.MethodGet, "/api/insights/activity?days=30", nil).expect(http.StatusOK).decode(&activity)
	if activity.Steps7 == nil || activity.WorkoutCount != 1 || *activity.Workouts[0].Title != "Footing" || activity.Workouts[0].Minutes != 34 {
		t.Fatalf("activity insights must average steps and list workouts: %+v", activity)
	}
	b.do(http.MethodGet, "/api/insights/sleep?days=5", nil).expect(http.StatusBadRequest)

	h.clock.Advance(2 * time.Hour)
	b.do(http.MethodPost, "/api/connections/"+src.Connection.ID+"/sync", nil).expect(http.StatusAccepted)
	if h.health.refreshCount() != 1 {
		t.Fatalf("an expired access token must be refreshed, got %d refreshes", h.health.refreshCount())
	}
	if n := h.scalar(`SELECT count(*) - count(DISTINCT wake_day) FROM sleep_sessions`); n != int64(0) {
		t.Fatalf("syncing again must not duplicate nights, got %v", n)
	}

	h.health.revokeEverything()
	h.clock.Advance(2 * time.Hour)
	b.do(http.MethodPost, "/api/connections/"+src.Connection.ID+"/sync", nil).expect(http.StatusAccepted)
	if s := b.source(); s.Connection.Status != "reauth_required" {
		t.Fatalf("a revoked grant must ask to reconnect: %+v", s.Connection)
	}
	b.do(http.MethodPost, "/api/connections/"+src.Connection.ID+"/sync", nil).expect(http.StatusConflict)

	b.connectHealth("two")
	if s := b.source(); s.Connection.Status != "active" || s.Connection.ID != src.Connection.ID {
		t.Fatalf("reconnecting must reactivate the same source: %+v", s.Connection)
	}

	b.do(http.MethodDelete, "/api/connections/"+src.Connection.ID, nil).expect(http.StatusNoContent)
	for _, table := range []string{"health_days", "sleep_sessions", "workouts", "workout_routes", "heart_rate_days", "health_connections"} {
		if n := h.scalar(`SELECT count(*) FROM ` + table); n != int64(0) {
			t.Errorf("disconnecting must erase %s, %v row(s) left", table, n)
		}
	}
}
