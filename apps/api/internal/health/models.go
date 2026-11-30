package health

import (
	"time"
	"uuid"
)

const MinutesPerDay = 1440

type StageKind string

const (
	StageLight StageKind = "light"
	StageDeep  StageKind = "deep"
	StageRem   StageKind = "rem"
	StageAwake StageKind = "awake"
)

type Day struct {
	Date                time.Time
	Steps               *int
	DistanceM           *float64
	ZoneMinutes         *int
	ModerateZoneMinutes *int
	VigorousZoneMinutes *int
	ActiveKcal          *float64
	TotalKcal           *float64
	RestingHR           *float64
	MinHR               *float64
	AvgHR               *float64
	MaxHR               *float64
	HrvMs               *float64
	RespiratoryRate     *float64
	Spo2Percent         *float64
	SkinTempC           *float64
	SkinTempBaselineC   *float64
}

type SleepStage struct {
	Start time.Time `json:"start"`
	End   time.Time `json:"end"`
	Kind  StageKind `json:"kind"`
}

type SleepSession struct {
	ExternalID    string
	WakeDay       time.Time
	Start         time.Time
	End           time.Time
	MinutesAsleep int
	MinutesAwake  int
	MinutesLight  int
	MinutesDeep   int
	MinutesRem    int
	Stages        []SleepStage
}

type Split struct {
	DistanceM     float64 `json:"distance_m"`
	ActiveSeconds float64 `json:"active_seconds"`
}

type Zones struct {
	LightSeconds    int `json:"light"`
	ModerateSeconds int `json:"moderate"`
	VigorousSeconds int `json:"vigorous"`
	PeakSeconds     int `json:"peak"`
}

type RouteStatus string

const (
	RouteReady       RouteStatus = "ready"
	RouteUnavailable RouteStatus = "unavailable"
)

type Workout struct {
	ID            uuid.UUID
	ExternalID    string
	Day           time.Time
	Start         time.Time
	End           time.Time
	ActivityType  *string
	DisplayName   *string
	ActiveSeconds *int
	DistanceM     *float64
	Kcal          *float64
	Steps         *int
	AvgHR         *float64
	MaxHR         *float64
	HasGPS        bool
	ElevationM    *float64
	Splits        []Split
	Zones         *Zones
	RouteStatus   *RouteStatus
}

type Samples struct {
	Seconds   []int      `json:"t"`
	DistanceM []float64  `json:"d"`
	HeartRate []*int     `json:"hr"`
	AltitudeM []*float64 `json:"alt"`
	Latitude  []*float64 `json:"lat"`
	Longitude []*float64 `json:"lng"`
}

type Route struct {
	Polyline string
	Samples  Samples
}

type PendingRoute struct {
	ExternalID string
	UserID     uuid.UUID
}

type HeartRateDay struct {
	Day time.Time
	BPM []int16
}

type Batch struct {
	Days      []Day
	Sleep     []SleepSession
	Workouts  []Workout
	HeartRate []HeartRateDay
}

func (b Batch) Empty() bool {
	return len(b.Days) == 0 && len(b.Sleep) == 0 && len(b.Workouts) == 0 && len(b.HeartRate) == 0
}

func Date(year int, month time.Month, day int) time.Time {
	return time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
}

func DateOf(t time.Time, loc *time.Location) time.Time {
	local := t.In(loc)
	return Date(local.Year(), local.Month(), local.Day())
}

type Window struct {
	Days     int
	Location *time.Location
	Now      time.Time
}

func (w Window) Today() time.Time {
	return DateOf(w.Now, w.Location)
}

func (w Window) First() time.Time {
	return w.Today().AddDate(0, 0, -(w.Days - 1))
}

type Pull struct {
	Batch   Batch
	Partial []string
}
