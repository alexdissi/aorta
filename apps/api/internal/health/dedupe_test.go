package health

import (
	"testing"
	"time"
	"uuid"
)

func TestMergeDuplicates(t *testing.T) {
	google, strava, oura := uuid.New(), uuid.New(), uuid.New()
	at := time.Date(2026, 11, 30, 11, 16, 0, 0, time.UTC)
	ready := RouteReady
	zones := &Zones{VigorousSeconds: 1380}
	kcal := 300.0
	elevation := 36.0
	run := func(conn uuid.UUID, offset, minutes int) Workout {
		start := at.Add(time.Duration(offset) * time.Minute)
		return Workout{ID: uuid.New(), ConnectionID: conn, Day: Date(2026, 11, 30), Start: start, End: start.Add(time.Duration(minutes) * time.Minute)}
	}

	g := run(google, 0, 29)
	g.HasGPS, g.RouteStatus, g.Zones = true, &ready, zones
	s := run(strava, 1, 28)
	s.HasGPS, s.Kcal, s.ElevationM = true, &kcal, &elevation
	o := run(oura, -1, 31)
	walkLater := run(strava, 90, 20)
	sameSourceBackToBack := run(google, 30, 20)

	out := MergeDuplicates([]Workout{s, g, o, walkLater, sameSourceBackToBack})
	if len(out) != 3 {
		t.Fatalf("one run seen by three sources must show once, got %d workouts", len(out))
	}
	merged := out[2]
	if merged.ID != g.ID {
		t.Fatalf("the workout with a ready route must be kept")
	}
	if merged.Kcal == nil || *merged.Kcal != 300 || merged.ElevationM == nil || merged.Zones == nil {
		t.Fatalf("missing fields must be filled from the duplicates: %+v", merged)
	}
	if out[0].ID != walkLater.ID || out[1].ID != sameSourceBackToBack.ID {
		t.Fatalf("separate sessions must stay, newest first")
	}
}

func TestMergeSameSource(t *testing.T) {
	strava, google := uuid.New(), uuid.New()
	at := time.Date(2026, 11, 6, 12, 13, 0, 0, time.UTC)
	ready := RouteReady
	imported := Workout{ID: uuid.New(), ConnectionID: strava, Start: at, End: at.Add(34 * time.Minute)}
	recorded := Workout{ID: uuid.New(), ConnectionID: strava, Start: at.Add(55 * time.Second), End: at.Add(36*time.Minute + 27*time.Second), HasGPS: true, RouteStatus: &ready}
	fromGoogle := Workout{ID: uuid.New(), ConnectionID: google, Start: at, End: at.Add(34 * time.Minute)}
	out := MergeDuplicates([]Workout{imported, recorded, fromGoogle})
	if len(out) != 1 || out[0].ID != recorded.ID {
		t.Fatalf("an imported copy and the recording of the same run must show once, the recorded one: %+v", out)
	}

	blip := Workout{ID: uuid.New(), ConnectionID: google, Start: at.Add(-time.Second), End: at.Add(23 * time.Second)}
	if out := MergeDuplicates([]Workout{blip, imported, recorded, fromGoogle}); len(out) != 1 {
		t.Fatalf("a few-second recording at the start of a run belongs to it, got %d", len(out))
	}

	walk := Workout{ID: uuid.New(), ConnectionID: strava, Start: at, End: at.Add(30 * time.Minute)}
	next := Workout{ID: uuid.New(), ConnectionID: strava, Start: at.Add(20 * time.Minute), End: at.Add(50 * time.Minute)}
	if out := MergeDuplicates([]Workout{walk, next}); len(out) != 2 {
		t.Fatalf("two sessions of one source that barely overlap stay apart, got %d", len(out))
	}
}

func TestMergePrefersDetailedRecording(t *testing.T) {
	google, strava := uuid.New(), uuid.New()
	at := time.Date(2026, 11, 30, 11, 16, 0, 0, time.UTC)
	ready := RouteReady
	cadence := 170.0
	g := Workout{
		ID: uuid.New(), ConnectionID: google, Start: at, End: at.Add(29 * time.Minute), HasGPS: true, RouteStatus: &ready,
		Zones: &Zones{PeakSeconds: 300}, Splits: []Split{{DistanceM: 1000, ActiveSeconds: 312}},
	}
	s := Workout{
		ID: uuid.New(), ConnectionID: strava, Start: at, End: at.Add(29 * time.Minute), HasGPS: true, RouteStatus: &ready,
		Extras: Extras{AvgCadence: &cadence, BestEfforts: []BestEffort{{Name: "1K", DistanceM: 1000, Seconds: 284}}},
	}
	out := MergeDuplicates([]Workout{g, s})
	if len(out) != 1 || out[0].ID != s.ID || out[0].Zones == nil || len(out[0].Members) != 2 {
		t.Fatalf("the detailed recording leads and keeps the other source's zones: %+v", out)
	}
}
