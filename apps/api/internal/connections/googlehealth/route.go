package googlehealth

import (
	"aorta/internal/connections"
	"aorta/internal/health"
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"time"
)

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
	common := make([]health.TrackPoint, 0, len(points))
	for _, pt := range points {
		c := health.TrackPoint{Time: pt.Time, Altitude: pt.Altitude, Distance: pt.Distance}
		if pt.Position != nil {
			lat, lng := pt.Position.Lat, pt.Position.Lng
			c.Lat, c.Lng = &lat, &lng
		}
		if pt.HeartRate != nil {
			v := pt.HeartRate.Value
			c.HeartRate = &v
		}
		common = append(common, c)
	}
	route, err := health.BuildRoute(common)
	if errors.Is(err, health.ErrNoPositions) {
		return health.Route{}, connections.ErrNoRoute
	}
	return route, err
}
