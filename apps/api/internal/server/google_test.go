package server_test

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

var paris = mustLocation("Europe/Paris")

func mustLocation(name string) *time.Location {
	loc, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}
	return loc
}

type fakeGoogle struct {
	t        *testing.T
	server   *httptest.Server
	now      func() time.Time
	mu       sync.Mutex
	valid    map[string]bool
	refresh  map[string]bool
	revoked  []string
	refreshs int
	throttle map[string]bool
	issued   int
}

func newFakeGoogle(t *testing.T, now func() time.Time) *fakeGoogle {
	f := &fakeGoogle{t: t, now: now, valid: map[string]bool{}, refresh: map[string]bool{}, throttle: map[string]bool{"daily-resting-heart-rate": true}}
	f.server = httptest.NewServer(http.HandlerFunc(f.serve))
	t.Cleanup(f.server.Close)
	return f
}

func (f *fakeGoogle) revokeEverything() {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.valid = map[string]bool{}
	f.refresh = map[string]bool{}
}

func (f *fakeGoogle) refreshCount() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.refreshs
}

func (f *fakeGoogle) revokedTokens() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]string(nil), f.revoked...)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (f *fakeGoogle) serve(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	switch {
	case r.URL.Path == "/token":
		_ = r.ParseForm()
		f.token(w, r)
	case r.URL.Path == "/revoke":
		_ = r.ParseForm()
		f.revoked = append(f.revoked, r.PostForm.Get("token"))
		w.WriteHeader(http.StatusOK)
	case strings.HasPrefix(r.URL.Path, "/v4/users/me/dataTypes/"):
		token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !f.valid[token] {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"error": map[string]any{"message": "invalid token"}})
			return
		}
		rest := strings.TrimPrefix(r.URL.Path, "/v4/users/me/dataTypes/")
		dataType, action, _ := strings.Cut(rest, "/")
		if f.throttle[dataType] {
			delete(f.throttle, dataType)
			writeJSON(w, http.StatusTooManyRequests, map[string]any{"error": map[string]any{"message": "slow down"}})
			return
		}
		if strings.HasSuffix(action, ":exportExerciseTcx") {
			w.Header().Set("Content-Type", "application/vnd.garmin.tcx+xml")
			_, _ = w.Write([]byte(fakeTcx))
			return
		}
		if action == "dataPoints:dailyRollUp" {
			f.rollup(w, r, dataType)
			return
		}
		f.list(w, r, dataType)
	default:
		http.NotFound(w, r)
	}
}

func (f *fakeGoogle) token(w http.ResponseWriter, r *http.Request) {
	switch r.PostForm.Get("grant_type") {
	case "authorization_code":
		code := r.PostForm.Get("code")
		access, refresh := "access-"+code, "refresh-"+code
		f.valid[access], f.refresh[refresh] = true, true
		writeJSON(w, http.StatusOK, map[string]any{"access_token": access, "refresh_token": refresh, "expires_in": 3600, "token_type": "Bearer"})
	case "refresh_token":
		f.refreshs++
		if !f.refresh[r.PostForm.Get("refresh_token")] {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "invalid_grant"})
			return
		}
		f.issued++
		access := fmt.Sprintf("access-refreshed-%d", f.issued)
		f.valid[access] = true
		writeJSON(w, http.StatusOK, map[string]any{"access_token": access, "expires_in": 3600, "token_type": "Bearer"})
	default:
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "unsupported_grant_type"})
	}
}

func civilJSON(d time.Time) map[string]any {
	return map[string]any{"date": map[string]any{"year": d.Year(), "month": int(d.Month()), "day": d.Day()}, "time": map[string]any{}}
}

func (f *fakeGoogle) today() time.Time {
	local := f.now().In(paris)
	return time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, time.UTC)
}

func (f *fakeGoogle) rollup(w http.ResponseWriter, r *http.Request, dataType string) {
	var body struct {
		Range struct {
			Start struct {
				Date struct{ Year, Month, Day int } `json:"date"`
			} `json:"start"`
			End struct {
				Date struct{ Year, Month, Day int } `json:"date"`
			} `json:"end"`
		} `json:"range"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	start := time.Date(body.Range.Start.Date.Year, time.Month(body.Range.Start.Date.Month), body.Range.Start.Date.Day, 0, 0, 0, 0, time.UTC)
	end := time.Date(body.Range.End.Date.Year, time.Month(body.Range.End.Date.Month), body.Range.End.Date.Day, 0, 0, 0, 0, time.UTC)
	today := f.today()
	var points []map[string]any
	for d := start; d.Before(end); d = d.AddDate(0, 0, 1) {
		ago := int(today.Sub(d).Hours() / 24)
		if ago < 0 || ago > 9 {
			continue
		}
		var v map[string]any
		switch dataType {
		case "steps":
			steps := 8000 + ago*250
			if ago == 0 {
				steps = 400
			}
			v = map[string]any{"countSum": fmt.Sprint(steps)}
		case "distance":
			v = map[string]any{"millimetersSum": "6200000"}
		case "active-zone-minutes":
			v = map[string]any{"sumInFatBurnHeartZone": 10, "sumInCardioHeartZone": "5", "sumInPeakHeartZone": 1}
		case "active-energy-burned":
			v = map[string]any{"kcalSum": 400 + ago*10}
		case "total-calories":
			v = map[string]any{"kcalSum": 2300}
		case "heart-rate":
			v = map[string]any{"beatsPerMinuteAvg": 68.4, "beatsPerMinuteMin": 48, "beatsPerMinuteMax": 151}
		}
		points = append(points, map[string]any{"civilStartTime": civilJSON(d), camel(dataType): v})
	}
	writeJSON(w, http.StatusOK, map[string]any{"rollupDataPoints": points})
}

func camel(dataType string) string {
	parts := strings.Split(dataType, "-")
	for i := 1; i < len(parts); i++ {
		parts[i] = strings.ToUpper(parts[i][:1]) + parts[i][1:]
	}
	return strings.Join(parts, "")
}

func (f *fakeGoogle) list(w http.ResponseWriter, r *http.Request, dataType string) {
	today := f.today()
	key := camel(dataType)
	var points []map[string]any
	next := ""
	daily := func(field string, value func(ago int) any) {
		for ago := 0; ago < 10; ago++ {
			d := today.AddDate(0, 0, -ago)
			points = append(points, map[string]any{key: map[string]any{
				"date": map[string]any{"year": d.Year(), "month": int(d.Month()), "day": d.Day()}, field: value(ago),
			}})
		}
	}
	switch dataType {
	case "daily-resting-heart-rate":
		daily("beatsPerMinute", func(ago int) any { return fmt.Sprint(55 + ago%3) })
	case "daily-heart-rate-variability":
		daily("averageHeartRateVariabilityMilliseconds", func(ago int) any { return 40.0 + float64(ago%4)*2 })
	case "daily-respiratory-rate":
		daily("breathsPerMinute", func(int) any { return 14.5 })
	case "daily-oxygen-saturation":
		daily("averagePercentage", func(int) any { return 96.5 })
	case "daily-sleep-temperature-derivations":
		daily("nightlyTemperatureCelsius", func(int) any { return 33.9 })
	case "sleep":
		if !strings.Contains(r.URL.Query().Get("filter"), "sleep.interval.end_time >=") {
			f.t.Errorf("sleep must be filtered by end time, got %q", r.URL.Query().Get("filter"))
		}
		ago := 0
		if r.URL.Query().Get("pageToken") == "night-2" {
			ago = 1
		} else {
			next = "night-2"
		}
		points = append(points, f.night(today.AddDate(0, 0, -ago)))
	case "exercise":
		start := time.Date(today.Year(), today.Month(), today.Day(), 7, 30, 0, 0, paris).AddDate(0, 0, -1)
		points = append(points, map[string]any{"name": "users/me/dataTypes/exercise/dataPoints/run-1", key: map[string]any{
			"interval":       map[string]any{"startTime": start.UTC().Format(time.RFC3339), "endTime": start.Add(35 * time.Minute).UTC().Format(time.RFC3339)},
			"exerciseType":   "RUNNING",
			"displayName":    "Footing",
			"activeDuration": "2040s",
			"metricsSummary": map[string]any{
				"distanceMillimeters": "5800000", "caloriesKcal": 410, "averageHeartRateBeatsPerMinute": "146", "maxHeartRateBeatsPerMinute": 171,
				"elevationGainMillimeters": 36294.5,
				"heartRateZoneDurations":   map[string]any{"lightTime": "0s", "moderateTime": "60s", "vigorousTime": "1380s", "peakTime": "300s"},
			},
			"exerciseMetadata": map[string]any{"hasGps": true},
			"splits": []any{
				map[string]any{"activeDuration": "312.4s", "splitType": "DISTANCE", "metricsSummary": map[string]any{"distanceMillimeters": 1000000}},
				map[string]any{"activeDuration": "305s", "splitType": "DISTANCE", "metricsSummary": map[string]any{"distanceMillimeters": 1000000}},
			},
		}})
	case "heart-rate":
		now := f.now()
		midnight := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, paris)
		for at := now.Add(-3 * time.Minute); !at.After(now); at = at.Add(6 * time.Second) {
			if at.Before(midnight) {
				continue
			}
			points = append(points, map[string]any{key: map[string]any{"sampleTime": map[string]any{"physicalTime": at.UTC().Format(time.RFC3339Nano)}, "beatsPerMinute": "72"}})
		}
	case "steps":
		at := f.now().Add(-time.Minute)
		points = append(points, map[string]any{key: map[string]any{"interval": map[string]any{"startTime": at.UTC().Format(time.RFC3339), "endTime": f.now().UTC().Format(time.RFC3339)}, "count": "1200"}})
	case "active-zone-minutes":
		points = []map[string]any{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"dataPoints": points, "nextPageToken": next})
}

func (f *fakeGoogle) night(wake time.Time) map[string]any {
	end := time.Date(wake.Year(), wake.Month(), wake.Day(), 7, 0, 0, 0, paris)
	start := end.Add(-8 * time.Hour)
	stage := func(from time.Duration, length time.Duration, kind string) map[string]any {
		return map[string]any{"startTime": start.Add(from).UTC().Format(time.RFC3339), "endTime": start.Add(from + length).UTC().Format(time.RFC3339), "type": kind}
	}
	return map[string]any{"name": "users/me/dataTypes/sleep/dataPoints/night-" + wake.Format("20060102"), "sleep": map[string]any{
		"interval": map[string]any{"startTime": start.UTC().Format(time.RFC3339), "endTime": end.UTC().Format(time.RFC3339)},
		"stages": []map[string]any{
			stage(0, 4*time.Hour, "LIGHT"),
			stage(4*time.Hour, 90*time.Minute, "DEEP"),
			stage(5*time.Hour+30*time.Minute, 2*time.Hour, "REM"),
			stage(7*time.Hour+30*time.Minute, 30*time.Minute, "AWAKE"),
		},
		"summary": map[string]any{"minutesAsleep": "450", "minutesAwake": "30"},
	}}
}

const fakeTcx = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Running"><Lap><Track>
<Trackpoint><Time>2026-11-30T07:30:00Z</Time><Position><LatitudeDegrees>48.8432</LatitudeDegrees><LongitudeDegrees>2.3650</LongitudeDegrees></Position><AltitudeMeters>34</AltitudeMeters><DistanceMeters>0</DistanceMeters><HeartRateBpm><Value>110</Value></HeartRateBpm></Trackpoint>
<Trackpoint><Time>2026-11-30T07:35:00Z</Time><Position><LatitudeDegrees>48.8500</LatitudeDegrees><LongitudeDegrees>2.3600</LongitudeDegrees></Position><AltitudeMeters>36</AltitudeMeters><DistanceMeters>1000</DistanceMeters><HeartRateBpm><Value>150</Value></HeartRateBpm></Trackpoint>
<Trackpoint><Time>2026-11-30T07:40:00Z</Time><Position><LatitudeDegrees>48.8560</LatitudeDegrees><LongitudeDegrees>2.3520</LongitudeDegrees></Position><AltitudeMeters>33</AltitudeMeters><DistanceMeters>2000</DistanceMeters><HeartRateBpm><Value>160</Value></HeartRateBpm></Trackpoint>
</Track></Lap></Activity></Activities></TrainingCenterDatabase>`
