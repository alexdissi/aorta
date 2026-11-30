package googlehealth

import (
	"aorta/internal/connections"
	"aorta/internal/health"
	"context"
	"encoding/xml"
	"fmt"
	"math"
	"strings"
	"time"
)

const (
	maxSamples      = 600
	simplifyMeters  = 2.5
	earthRadius     = 6371000.0
	polylinePrecise = 1e5
)

const polylineAlphabet = "?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~"

type trackpoint struct {
	Time     time.Time `xml:"Time"`
	Position *struct {
		Lat float64 `xml:"LatitudeDegrees"`
		Lng float64 `xml:"LongitudeDegrees"`
	} `xml:"Position"`
	Altitude  *float64 `xml:"AltitudeMeters"`
	Distance  *float64 `xml:"DistanceMeters"`
	HeartRate *struct {
		Value int `xml:"Value"`
	} `xml:"HeartRateBpm"`
}

type tcxDocument struct {
	Activities []struct {
		Laps []struct {
			Tracks []struct {
				Points []trackpoint `xml:"Trackpoint"`
			} `xml:"Track"`
		} `xml:"Lap"`
	} `xml:"Activities>Activity"`
}

func (p *Provider) Route(ctx context.Context, token, externalID string) (health.Route, error) {
	raw, err := p.api.exerciseTcx(ctx, token, externalID)
	if err != nil {
		if apiErr, ok := err.(*apiError); ok && apiErr.Status >= 400 && apiErr.Status < 500 {
			return health.Route{}, connections.ErrNoRoute
		}
		return health.Route{}, err
	}
	return parseRoute(raw)
}

func parseRoute(raw []byte) (health.Route, error) {
	var doc tcxDocument
	err := xml.Unmarshal(raw, &doc)
	if err != nil {
		return health.Route{}, fmt.Errorf("decode tcx: %w", err)
	}
	var points []trackpoint
	for _, a := range doc.Activities {
		for _, l := range a.Laps {
			for _, t := range l.Tracks {
				points = append(points, t.Points...)
			}
		}
	}
	var path [][2]float64
	for _, pt := range points {
		if pt.Position != nil && (pt.Position.Lat != 0 || pt.Position.Lng != 0) {
			path = append(path, [2]float64{pt.Position.Lat, pt.Position.Lng})
		}
	}
	if len(path) < 2 {
		return health.Route{}, connections.ErrNoRoute
	}
	return health.Route{Polyline: encodePolyline(simplify(path, simplifyMeters)), Samples: samplesOf(points)}, nil
}

func samplesOf(points []trackpoint) health.Samples {
	var timed []trackpoint
	for _, pt := range points {
		if !pt.Time.IsZero() {
			timed = append(timed, pt)
		}
	}
	s := health.Samples{
		Seconds: []int{}, DistanceM: []float64{}, HeartRate: []*int{}, AltitudeM: []*float64{},
		Latitude: []*float64{}, Longitude: []*float64{},
	}
	if len(timed) == 0 {
		return s
	}
	step := max(1, int(math.Ceil(float64(len(timed))/maxSamples)))
	start := timed[0].Time
	var distance float64
	for i := 0; i < len(timed); i += step {
		pt := timed[i]
		if pt.Distance != nil {
			distance = math.Max(distance, *pt.Distance)
		}
		s.Seconds = append(s.Seconds, int(pt.Time.Sub(start).Seconds()))
		s.DistanceM = append(s.DistanceM, math.Round(distance*10)/10)
		var hr *int
		if pt.HeartRate != nil && pt.HeartRate.Value > 0 {
			v := pt.HeartRate.Value
			hr = &v
		}
		s.HeartRate = append(s.HeartRate, hr)
		var alt *float64
		if pt.Altitude != nil {
			v := math.Round(*pt.Altitude*10) / 10
			alt = &v
		}
		s.AltitudeM = append(s.AltitudeM, alt)
		var lat, lng *float64
		if pt.Position != nil {
			la, ln := round6(pt.Position.Lat), round6(pt.Position.Lng)
			lat, lng = &la, &ln
		}
		s.Latitude = append(s.Latitude, lat)
		s.Longitude = append(s.Longitude, lng)
	}
	return s
}

func round6(v float64) float64 {
	return math.Round(v*1e6) / 1e6
}

func project(p, origin [2]float64) (float64, float64) {
	lat := origin[0] * math.Pi / 180
	x := (p[1] - origin[1]) * math.Pi / 180 * math.Cos(lat) * earthRadius
	y := (p[0] - origin[0]) * math.Pi / 180 * earthRadius
	return x, y
}

func distanceToSegment(p, a, b, origin [2]float64) float64 {
	px, py := project(p, origin)
	ax, ay := project(a, origin)
	bx, by := project(b, origin)
	dx, dy := bx-ax, by-ay
	if dx == 0 && dy == 0 {
		return math.Hypot(px-ax, py-ay)
	}
	t := math.Max(0, math.Min(1, ((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy)))
	return math.Hypot(px-(ax+t*dx), py-(ay+t*dy))
}

func simplify(path [][2]float64, tolerance float64) [][2]float64 {
	keep := make([]bool, len(path))
	keep[0], keep[len(path)-1] = true, true
	type span struct{ from, to int }
	stack := []span{{0, len(path) - 1}}
	for len(stack) > 0 {
		s := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		worst, index := 0.0, -1
		for i := s.from + 1; i < s.to; i++ {
			if d := distanceToSegment(path[i], path[s.from], path[s.to], path[0]); d > worst {
				worst, index = d, i
			}
		}
		if index >= 0 && worst > tolerance {
			keep[index] = true
			stack = append(stack, span{s.from, index}, span{index, s.to})
		}
	}
	out := make([][2]float64, 0, len(path))
	for i, p := range path {
		if keep[i] {
			out = append(out, p)
		}
	}
	return out
}

func encodePolyline(path [][2]float64) string {
	var b strings.Builder
	var prevLat, prevLng int
	for _, p := range path {
		lat := int(math.Round(p[0] * polylinePrecise))
		lng := int(math.Round(p[1] * polylinePrecise))
		encodeValue(&b, lat-prevLat)
		encodeValue(&b, lng-prevLng)
		prevLat, prevLng = lat, lng
	}
	return b.String()
}

func encodeValue(b *strings.Builder, v int) {
	shifted := v << 1
	if v < 0 {
		shifted = ^shifted
	}
	for shifted >= 0x20 {
		b.WriteByte(polylineAlphabet[0x20|(shifted&0x1f)])
		shifted >>= 5
	}
	b.WriteByte(polylineAlphabet[shifted])
}
