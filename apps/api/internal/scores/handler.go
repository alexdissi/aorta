package scores

import (
	"aorta/internal/health"
	"aorta/internal/platform/httpx"
	"math"
	"net/http"
	"time"

	"github.com/labstack/echo/v5"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) Bind(g *echo.Group) {
	g.GET("", h.scores)
}

type DriverOutput struct {
	Value    *float64 `json:"value"`
	Baseline *float64 `json:"baseline"`
}

type SleepPartsOutput struct {
	Duration     int  `json:"duration"`
	Deep         int  `json:"deep"`
	Rem          int  `json:"rem"`
	Continuity   int  `json:"continuity"`
	Timing       *int `json:"timing"`
	WakeBouts    int  `json:"wake_bouts"`
	TimingOffset *int `json:"timing_offset"`
}

func PartsOutput(p *SleepParts) *SleepPartsOutput {
	if p == nil {
		return nil
	}
	return &SleepPartsOutput{
		Duration: int(math.Round(p.Duration)), Deep: int(math.Round(p.Deep)), Rem: int(math.Round(p.Rem)),
		Continuity: int(math.Round(p.Continuity)), Timing: rounded(p.Timing), WakeBouts: p.WakeBouts, TimingOffset: rounded(p.TimingDev),
	}
}

type DayOutput struct {
	Date         string            `json:"date"`
	Recovery     *int              `json:"recovery"`
	Sleep        *int              `json:"sleep"`
	SleepParts   *SleepPartsOutput `json:"sleep_parts"`
	Effort       *int              `json:"effort"`
	MinutesSleep *int              `json:"minutes_asleep"`
	HRV          DriverOutput      `json:"hrv"`
	RestingHR    DriverOutput      `json:"resting_hr"`
}

func rounded(v *float64) *int {
	if v == nil {
		return nil
	}
	r := int(math.Round(*v))
	return &r
}

func oneDecimal(v *float64) *float64 {
	if v == nil {
		return nil
	}
	r := math.Round(*v*10) / 10
	return &r
}

func toOutput(s DayScores) DayOutput {
	return DayOutput{
		Date: s.Date.Format(time.DateOnly), Recovery: rounded(s.Recovery), Sleep: rounded(s.Sleep), SleepParts: PartsOutput(s.SleepParts), Effort: rounded(s.Effort),
		MinutesSleep: s.MinutesSleep,
		HRV:          DriverOutput{Value: oneDecimal(s.HRV.Value), Baseline: oneDecimal(s.HRV.Baseline)},
		RestingHR:    DriverOutput{Value: oneDecimal(s.RestingHR.Value), Baseline: oneDecimal(s.RestingHR.Baseline)},
	}
}

func (h *Handler) scores(c *echo.Context) error {
	id, err := httpx.CurrentIdentity(c)
	if err != nil {
		return err
	}
	r, err := health.ParseRange(c.QueryParam("from"), c.QueryParam("to"))
	if err != nil {
		return err
	}
	days, err := h.svc.Range(c.Request().Context(), id.UserID, r)
	if err != nil {
		return err
	}
	out := make([]DayOutput, len(days))
	for i, d := range days {
		out[i] = toOutput(d)
	}
	return c.JSON(http.StatusOK, out)
}
