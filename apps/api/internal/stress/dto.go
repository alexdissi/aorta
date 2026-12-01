package stress

import (
	"math"
	"time"
)

type BinOutput struct {
	Score *int  `json:"score"`
	State State `json:"state"`
}

type DayOutput struct {
	Date     string      `json:"date"`
	Score    *int        `json:"score"`
	Awake    *int        `json:"awake"`
	Sleep    *int        `json:"sleep"`
	Peak     *int        `json:"peak"`
	Lowest   *int        `json:"lowest"`
	Low      int         `json:"low_minutes"`
	Medium   int         `json:"medium_minutes"`
	High     int         `json:"high_minutes"`
	Measured int         `json:"measured_minutes"`
	Active   int         `json:"active_minutes"`
	Bins     []BinOutput `json:"bins"`
	Resting  float64     `json:"resting_hr"`
	MaxHR    float64     `json:"max_hr"`
}

type TrendDay struct {
	Date  string `json:"date"`
	Score *int   `json:"score"`
	Awake *int   `json:"awake"`
	Sleep *int   `json:"sleep"`
}

type TrendOutput struct {
	Days    []TrendDay `json:"days"`
	Normals Normals    `json:"normals"`
}

type Normals struct {
	Score *Normal `json:"score"`
	Awake *Normal `json:"awake"`
	Sleep *Normal `json:"sleep"`
}

type Normal struct {
	Mean int `json:"mean"`
	Lo   int `json:"lo"`
	Hi   int `json:"hi"`
}

func rounded(v *float64) *int {
	if v == nil {
		return nil
	}
	r := int(math.Round(*v))
	return &r
}

func toDay(d Day) DayOutput {
	out := DayOutput{
		Date: d.Date.Format(time.DateOnly), Score: rounded(d.Score), Awake: rounded(d.Awake), Sleep: rounded(d.Sleep),
		Peak: rounded(d.Peak), Lowest: rounded(d.Lowest), Low: d.LowMinutes, Medium: d.MidMinutes, High: d.HighMinutes,
		Measured: d.Measured, Active: d.Active, Resting: math.Round(d.RestingHR*10) / 10, MaxHR: math.Round(d.MaxHR),
		Bins: make([]BinOutput, len(d.Bins)),
	}
	for i, b := range d.Bins {
		out.Bins[i] = BinOutput{Score: rounded(b.Score), State: b.State}
	}
	return out
}

func normalOf(values []float64) *Normal {
	if len(values) < minBaseline {
		return nil
	}
	mean, sd := meanSD(values)
	return &Normal{Mean: int(math.Round(mean)), Lo: int(math.Round(math.Max(0, mean-sd))), Hi: int(math.Round(math.Min(100, mean+sd)))}
}

func toTrend(days []Day) TrendOutput {
	out := TrendOutput{Days: make([]TrendDay, 0, len(days))}
	var score, awake, sleep []float64
	for _, d := range days {
		out.Days = append(out.Days, TrendDay{Date: d.Date.Format(time.DateOnly), Score: rounded(d.Score), Awake: rounded(d.Awake), Sleep: rounded(d.Sleep)})
		if d.Score != nil {
			score = append(score, *d.Score)
		}
		if d.Awake != nil {
			awake = append(awake, *d.Awake)
		}
		if d.Sleep != nil {
			sleep = append(sleep, *d.Sleep)
		}
	}
	out.Normals = Normals{Score: normalOf(score), Awake: normalOf(awake), Sleep: normalOf(sleep)}
	return out
}
