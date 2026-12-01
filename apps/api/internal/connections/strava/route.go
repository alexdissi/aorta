package strava

import (
	"aorta/internal/connections"
	"aorta/internal/health"
	"context"
	"errors"
	"math"
	"strings"
	"time"
)

type streams struct {
	LatLng    *struct{ Data [][2]float64 } `json:"latlng"`
	Time      *struct{ Data []int }        `json:"time"`
	Distance  *struct{ Data []float64 }    `json:"distance"`
	Heartrate *struct{ Data []int }        `json:"heartrate"`
	Altitude  *struct{ Data []float64 }    `json:"altitude"`
	Cadence   *struct{ Data []float64 }    `json:"cadence"`
}

type detail struct {
	SportType   string `json:"sport_type"`
	BestEfforts []struct {
		Name        string  `json:"name"`
		Distance    float64 `json:"distance"`
		MovingTime  int     `json:"moving_time"`
		ElapsedTime int     `json:"elapsed_time"`
		PRRank      *int    `json:"pr_rank"`
	} `json:"best_efforts"`
	SplitsMetric []struct {
		Distance   float64 `json:"distance"`
		MovingTime int     `json:"moving_time"`
	} `json:"splits_metric"`
	Gear *struct {
		Name     string  `json:"name"`
		Distance float64 `json:"distance"`
	} `json:"gear"`
	AverageCadence    *float64 `json:"average_cadence"`
	SufferScore       *float64 `json:"suffer_score"`
	PerceivedExertion *float64 `json:"perceived_exertion"`
	Description       *string  `json:"description"`
}

func running(sport string) bool {
	return sport == "Run" || sport == "TrailRun" || sport == "VirtualRun" || sport == "Walk" || sport == "Hike"
}

func extras(d detail) (health.Extras, []health.Split) {
	var e health.Extras
	for _, b := range d.BestEfforts {
		e.BestEfforts = append(e.BestEfforts, health.BestEffort{Name: b.Name, DistanceM: b.Distance, Seconds: b.ElapsedTime, PRRank: b.PRRank})
	}
	if d.Gear != nil && d.Gear.Name != "" {
		e.Gear = &health.Gear{Name: d.Gear.Name, DistanceKm: math.Round(d.Gear.Distance/100) / 10}
	}
	if d.AverageCadence != nil && *d.AverageCadence > 0 {
		c := *d.AverageCadence
		if running(d.SportType) {
			c *= 2
		}
		e.AvgCadence = &c
	}
	if d.SufferScore != nil {
		v := int(math.Round(*d.SufferScore))
		e.RelativeEffort = &v
	}
	if d.PerceivedExertion != nil {
		v := int(math.Round(*d.PerceivedExertion))
		e.PerceivedExertion = &v
	}
	if d.Description != nil && strings.TrimSpace(*d.Description) != "" {
		text := strings.TrimSpace(*d.Description)
		e.Description = &text
	}
	var splits []health.Split
	for _, sp := range d.SplitsMetric {
		if sp.Distance > 0 {
			splits = append(splits, health.Split{DistanceM: sp.Distance, ActiveSeconds: float64(sp.MovingTime)})
		}
	}
	return e, splits
}

func (p *Provider) Route(ctx context.Context, token, externalID string) (health.Route, error) {
	id, ok := strings.CutPrefix(externalID, "strava:")
	if !ok {
		return health.Route{}, connections.ErrNoRoute
	}
	var d detail
	err := p.api.get(ctx, token, "/activities/"+id+"?include_all_efforts=false", &d)
	if err == nil {
		var s streams
		err = p.api.get(ctx, token, "/activities/"+id+"/streams?keys=latlng,time,distance,heartrate,altitude,cadence&key_by_type=true", &s)
		if err == nil {
			route, err := buildRoute(time.Unix(0, 0).UTC(), s, running(d.SportType))
			if err != nil {
				return health.Route{}, err
			}
			route.Extras, route.Splits = extras(d)
			return route, nil
		}
	}
	if apiErr, ok := errors.AsType[*apiError](err); ok && apiErr.Status >= 400 && apiErr.Status < 500 {
		return health.Route{}, connections.ErrNoRoute
	}
	return health.Route{}, err
}

func buildRoute(start time.Time, s streams, steps bool) (health.Route, error) {
	if s.Time == nil || s.LatLng == nil {
		return health.Route{}, connections.ErrNoRoute
	}
	points := make([]health.TrackPoint, len(s.Time.Data))
	for i, t := range s.Time.Data {
		pt := health.TrackPoint{Time: start.Add(time.Duration(t) * time.Second)}
		if i < len(s.LatLng.Data) {
			lat, lng := s.LatLng.Data[i][0], s.LatLng.Data[i][1]
			pt.Lat, pt.Lng = &lat, &lng
		}
		if s.Distance != nil && i < len(s.Distance.Data) {
			d := s.Distance.Data[i]
			pt.Distance = &d
		}
		if s.Heartrate != nil && i < len(s.Heartrate.Data) {
			hr := s.Heartrate.Data[i]
			pt.HeartRate = &hr
		}
		if s.Cadence != nil && i < len(s.Cadence.Data) {
			c := s.Cadence.Data[i]
			if steps {
				c *= 2
			}
			pt.Cadence = &c
		}
		if s.Altitude != nil && i < len(s.Altitude.Data) {
			alt := s.Altitude.Data[i]
			pt.Altitude = &alt
		}
		points[i] = pt
	}
	route, err := health.BuildRoute(points)
	if errors.Is(err, health.ErrNoPositions) {
		return health.Route{}, connections.ErrNoRoute
	}
	return route, err
}
