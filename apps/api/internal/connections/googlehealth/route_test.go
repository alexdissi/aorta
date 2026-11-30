package googlehealth

import (
	"aorta/internal/connections"
	"errors"
	"testing"
)

const sampleTcx = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
 <Activities><Activity Sport="Running"><Lap StartTime="2026-11-30T11:16:40Z"><Track>
  <Trackpoint><Time>2026-11-30T11:16:40Z</Time><Position><LatitudeDegrees>38.5</LatitudeDegrees><LongitudeDegrees>-120.2</LongitudeDegrees></Position><AltitudeMeters>35.2</AltitudeMeters><DistanceMeters>0</DistanceMeters><HeartRateBpm><Value>120</Value></HeartRateBpm></Trackpoint>
  <Trackpoint><Time>2026-11-30T11:16:41Z</Time><Position><LatitudeDegrees>38.50001</LatitudeDegrees><LongitudeDegrees>-120.2</LongitudeDegrees></Position><DistanceMeters>1.1</DistanceMeters></Trackpoint>
  <Trackpoint><Time>2026-11-30T11:17:40Z</Time><Position><LatitudeDegrees>40.7</LatitudeDegrees><LongitudeDegrees>-120.95</LongitudeDegrees></Position><DistanceMeters>250</DistanceMeters><HeartRateBpm><Value>150</Value></HeartRateBpm></Trackpoint>
  <Trackpoint><Time>2026-11-30T11:18:40Z</Time><Position><LatitudeDegrees>43.252</LatitudeDegrees><LongitudeDegrees>-126.453</LongitudeDegrees></Position><DistanceMeters>500</DistanceMeters></Trackpoint>
 </Track></Lap></Activity></Activities>
</TrainingCenterDatabase>`

func TestParseRoute(t *testing.T) {
	route, err := parseRoute([]byte(sampleTcx))
	if err != nil {
		t.Fatal(err)
	}
	if route.Polyline != "_p~iF~ps|U_ulLnnqC_mqNvxq`@" {
		t.Fatalf("polyline = %q", route.Polyline)
	}
	s := route.Samples
	if len(s.Seconds) != 4 || s.Seconds[3] != 120 || s.DistanceM[3] != 500 {
		t.Fatalf("samples = %+v", s)
	}
	if s.Latitude[3] == nil || *s.Latitude[3] != 43.252 || s.Longitude[0] == nil {
		t.Fatalf("positions = %+v", s.Latitude)
	}
	if s.HeartRate[0] == nil || *s.HeartRate[0] != 120 || s.HeartRate[1] != nil || s.AltitudeM[0] == nil {
		t.Fatalf("hr/alt = %+v %+v", s.HeartRate, s.AltitudeM)
	}
}

func TestParseRouteWithoutGPS(t *testing.T) {
	_, err := parseRoute([]byte(`<TrainingCenterDatabase><Activities><Activity><Lap><Track><Trackpoint><Time>2026-11-30T11:16:40Z</Time></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>`))
	if !errors.Is(err, connections.ErrNoRoute) {
		t.Fatalf("err = %v", err)
	}
}
