package googlehealth

import (
	"aorta/internal/health"
	"bytes"
	"encoding/json"
	"math"
	"strconv"
	"strings"
	"time"
)

type num struct {
	Value float64
	Valid bool
}

func (n *num) UnmarshalJSON(raw []byte) error {
	raw = bytes.TrimSpace(raw)
	if bytes.Equal(raw, []byte("null")) || len(raw) == 0 {
		return nil
	}
	text := string(bytes.Trim(raw, `"`))
	text = strings.TrimSuffix(text, "s")
	v, err := strconv.ParseFloat(strings.TrimSpace(text), 64)
	if err != nil || math.IsNaN(v) || math.IsInf(v, 0) {
		return nil
	}
	n.Value, n.Valid = v, true
	return nil
}

func (n num) ptr() *float64 {
	if !n.Valid {
		return nil
	}
	v := n.Value
	return &v
}

func (n num) intPtr() *int {
	if !n.Valid {
		return nil
	}
	v := int(math.Round(n.Value))
	return &v
}

func (n num) or(fallback float64) float64 {
	if n.Valid {
		return n.Value
	}
	return fallback
}

type civilDate struct {
	Year  num `json:"year"`
	Month num `json:"month"`
	Day   num `json:"day"`
}

func (d civilDate) date() (time.Time, bool) {
	if !d.Year.Valid || !d.Month.Valid || !d.Day.Valid {
		return time.Time{}, false
	}
	return health.Date(int(d.Year.Value), time.Month(int(d.Month.Value)), int(d.Day.Value)), true
}

type interval struct {
	StartTime time.Time `json:"startTime"`
	EndTime   time.Time `json:"endTime"`
}

type dailyPayload struct {
	Date        civilDate `json:"date"`
	BPM         num       `json:"beatsPerMinute"`
	HRV         num       `json:"averageHeartRateVariabilityMilliseconds"`
	Breaths     num       `json:"breathsPerMinute"`
	Oxygen      num       `json:"averagePercentage"`
	Temperature num       `json:"nightlyTemperatureCelsius"`
	Baseline    num       `json:"baselineTemperatureCelsius"`
}

type sleepPayload struct {
	Interval interval `json:"interval"`
	Stages   []struct {
		StartTime time.Time `json:"startTime"`
		EndTime   time.Time `json:"endTime"`
		Type      string    `json:"type"`
	} `json:"stages"`
	Summary struct {
		MinutesAsleep num `json:"minutesAsleep"`
		MinutesAwake  num `json:"minutesAwake"`
	} `json:"summary"`
}

type exercisePayload struct {
	Interval       interval `json:"interval"`
	ExerciseType   string   `json:"exerciseType"`
	DisplayName    string   `json:"displayName"`
	ActiveDuration num      `json:"activeDuration"`
	MetricsSummary struct {
		DistanceMillimeters      num `json:"distanceMillimeters"`
		CaloriesKcal             num `json:"caloriesKcal"`
		Steps                    num `json:"steps"`
		AverageHeartRate         num `json:"averageHeartRateBeatsPerMinute"`
		MaxHeartRate             num `json:"maxHeartRateBeatsPerMinute"`
		ElevationGainMillimeters num `json:"elevationGainMillimeters"`
		HeartRateZoneDurations   *struct {
			Light    num `json:"lightTime"`
			Moderate num `json:"moderateTime"`
			Vigorous num `json:"vigorousTime"`
			Peak     num `json:"peakTime"`
		} `json:"heartRateZoneDurations"`
	} `json:"metricsSummary"`
	Splits []struct {
		ActiveDuration num    `json:"activeDuration"`
		SplitType      string `json:"splitType"`
		MetricsSummary struct {
			DistanceMillimeters num `json:"distanceMillimeters"`
		} `json:"metricsSummary"`
	} `json:"splits"`
	ExerciseMetadata struct {
		HasGPS bool `json:"hasGps"`
	} `json:"exerciseMetadata"`
}

type heartRatePayload struct {
	SampleTime struct {
		PhysicalTime time.Time `json:"physicalTime"`
	} `json:"sampleTime"`
	BPM num `json:"beatsPerMinute"`
}

type intervalCountPayload struct {
	Interval          interval `json:"interval"`
	Count             num      `json:"count"`
	ActiveZoneMinutes num      `json:"activeZoneMinutes"`
	HeartRateZone     string   `json:"heartRateZone"`
}

type rollupPayload struct {
	CountSum       num `json:"countSum"`
	MillimetersSum num `json:"millimetersSum"`
	KcalSum        num `json:"kcalSum"`
	FatBurn        num `json:"sumInFatBurnHeartZone"`
	Cardio         num `json:"sumInCardioHeartZone"`
	Peak           num `json:"sumInPeakHeartZone"`
	BPMAvg         num `json:"beatsPerMinuteAvg"`
	BPMMin         num `json:"beatsPerMinuteMin"`
	BPMMax         num `json:"beatsPerMinuteMax"`
}

type point[T any] struct {
	Name  string
	Value T
}

func unionKey(dataType string) string {
	parts := strings.Split(dataType, "-")
	for i := 1; i < len(parts); i++ {
		if parts[i] != "" {
			parts[i] = strings.ToUpper(parts[i][:1]) + parts[i][1:]
		}
	}
	return strings.Join(parts, "")
}

func decodePoints[T any](dataType string, raw []map[string]json.RawMessage) []point[T] {
	key := unionKey(dataType)
	out := make([]point[T], 0, len(raw))
	for _, r := range raw {
		union, ok := r[key]
		if !ok {
			continue
		}
		var v T
		if json.Unmarshal(union, &v) != nil {
			continue
		}
		var name string
		_ = json.Unmarshal(r["name"], &name)
		out = append(out, point[T]{Name: name, Value: v})
	}
	return out
}

type rollupPoint struct {
	Day   time.Time
	Value rollupPayload
}

func decodeRollups(dataType string, raw []map[string]json.RawMessage) []rollupPoint {
	key := unionKey(dataType)
	out := make([]rollupPoint, 0, len(raw))
	for _, r := range raw {
		var start struct {
			Date civilDate `json:"date"`
		}
		if json.Unmarshal(r["civilStartTime"], &start) != nil {
			continue
		}
		day, ok := start.Date.date()
		if !ok {
			continue
		}
		var v rollupPayload
		if union, ok := r[key]; ok {
			_ = json.Unmarshal(union, &v)
		}
		out = append(out, rollupPoint{Day: day, Value: v})
	}
	return out
}
