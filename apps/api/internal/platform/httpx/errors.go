package httpx

import (
	"context"
	"errors"
	"net/http"

	"github.com/labstack/echo/v5"
)

type AppError struct {
	Status int
	Code   string
	Msg    string
	Fields map[string]string
}

func (e *AppError) Error() string { return e.Msg }

func newError(status int, code, msg string) *AppError {
	return &AppError{Status: status, Code: code, Msg: msg}
}

func Invalid(code, msg string) *AppError      { return newError(http.StatusBadRequest, code, msg) }
func Unauthorized(code, msg string) *AppError { return newError(http.StatusUnauthorized, code, msg) }
func Forbidden(code, msg string) *AppError    { return newError(http.StatusForbidden, code, msg) }
func NotFound(code, msg string) *AppError     { return newError(http.StatusNotFound, code, msg) }
func Conflict(code, msg string) *AppError     { return newError(http.StatusConflict, code, msg) }
func TooMany(code, msg string) *AppError      { return newError(http.StatusTooManyRequests, code, msg) }
func BadGateway(code, msg string) *AppError   { return newError(http.StatusBadGateway, code, msg) }

type ErrorBody struct {
	Error  string            `json:"error"`
	Code   string            `json:"code,omitempty"`
	Fields map[string]string `json:"fields,omitempty"`
}

const StatusClientClosedRequest = 499

func WriteError(c *echo.Context, err error) error {
	if errors.Is(err, context.Canceled) {
		return c.NoContent(StatusClientClosedRequest)
	}
	if app, ok := errors.AsType[*AppError](err); ok {
		return c.JSON(app.Status, ErrorBody{Error: app.Msg, Code: app.Code, Fields: app.Fields})
	}
	if he, ok := errors.AsType[*echo.HTTPError](err); ok {
		return c.JSON(he.Code, ErrorBody{Error: http.StatusText(he.Code)})
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return c.JSON(http.StatusServiceUnavailable, ErrorBody{Error: "The request took too long, please try again", Code: "timeout"})
	}
	return c.JSON(http.StatusInternalServerError, ErrorBody{Error: "Internal server error", Code: "internal"})
}

func IsServerError(err error) bool {
	if errors.Is(err, context.Canceled) {
		return false
	}
	if _, ok := errors.AsType[*AppError](err); ok {
		return false
	}
	if he, ok := errors.AsType[*echo.HTTPError](err); ok {
		return he.Code >= 500
	}
	return true
}
