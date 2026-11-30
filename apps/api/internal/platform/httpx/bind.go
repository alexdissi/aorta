package httpx

import (
	"net/http"
	"net/mail"
	"strings"

	"github.com/labstack/echo/v5"
)

type Validator interface {
	Validate(v *Fields)
}

type Fields struct {
	errs map[string]string
}

func (f *Fields) Add(field, msg string) {
	if f.errs == nil {
		f.errs = map[string]string{}
	}
	if _, exists := f.errs[field]; !exists {
		f.errs[field] = msg
	}
}

func (f *Fields) Require(field, value string) {
	if strings.TrimSpace(value) == "" {
		f.Add(field, "is required")
	}
}

func (f *Fields) Email(field, value string) {
	addr, err := mail.ParseAddress(value)
	if err != nil || addr.Address != strings.TrimSpace(value) || len(value) > 254 {
		f.Add(field, "must be a valid email")
	}
}

func (f *Fields) MaxLen(field, value string, max int) {
	if len([]rune(value)) > max {
		f.Add(field, "is too long")
	}
}

func (f *Fields) OneOf(field, value string, allowed ...string) {
	for _, a := range allowed {
		if value == a {
			return
		}
	}
	f.Add(field, "has an invalid value")
}

func (f *Fields) Range(field string, value, min, max int) {
	if value < min || value > max {
		f.Add(field, "is out of range")
	}
}

func Bind[T any](c *echo.Context) (T, error) {
	var req T
	err := c.Bind(&req)
	if err != nil {
		return req, Invalid("invalid_body", "Invalid request body")
	}
	if v, ok := any(&req).(Validator); ok {
		var f Fields
		v.Validate(&f)
		if len(f.errs) > 0 {
			return req, &AppError{Status: http.StatusBadRequest, Code: "validation_failed", Msg: "Validation failed", Fields: f.errs}
		}
	}
	return req, nil
}
