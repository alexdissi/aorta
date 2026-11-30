package googlehealth

import (
	"aorta/internal/connections"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const (
	maxRetries   = 3
	maxBodyBytes = 32 << 20
)

type apiError struct {
	Status  int
	Message string
}

func (e *apiError) Error() string {
	return fmt.Sprintf("google health: status %d: %s", e.Status, e.Message)
}

func (e *apiError) transient() bool {
	return e.Status == http.StatusTooManyRequests || e.Status >= 500 || strings.Contains(e.Message, "DEADLINE_EXCEEDED")
}

type client struct {
	base       string
	http       *http.Client
	retryDelay time.Duration
}

type page struct {
	DataPoints       []map[string]json.RawMessage `json:"dataPoints"`
	RollupDataPoints []map[string]json.RawMessage `json:"rollupDataPoints"`
	NextPageToken    string                       `json:"nextPageToken"`
}

func (c *client) send(ctx context.Context, token, method, endpoint string, body any) (page, error) {
	var payload []byte
	if body != nil {
		var err error
		payload, err = json.Marshal(body)
		if err != nil {
			return page{}, fmt.Errorf("encode request: %w", err)
		}
	}
	raw, err := c.retry(ctx, token, method, endpoint, payload)
	if err != nil {
		return page{}, err
	}
	var p page
	if len(bytes.TrimSpace(raw)) == 0 {
		return p, nil
	}
	err = json.Unmarshal(raw, &p)
	if err != nil {
		return page{}, fmt.Errorf("decode google health response: %w", err)
	}
	return p, nil
}

func (c *client) retry(ctx context.Context, token, method, endpoint string, payload []byte) ([]byte, error) {
	for attempt := 0; ; attempt++ {
		raw, err := c.perform(ctx, token, method, endpoint, payload)
		apiErr, ok := errors.AsType[*apiError](err)
		permanent := errors.Is(err, connections.ErrGrantRevoked) || errors.Is(err, connections.ErrScopeMissing)
		transient := (ok && apiErr.transient()) || (!ok && err != nil && !permanent && ctx.Err() == nil)
		if err == nil || !transient || attempt >= maxRetries {
			return raw, err
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(c.retryDelay << attempt):
		}
	}
}

func (c *client) perform(ctx context.Context, token, method, endpoint string, payload []byte) ([]byte, error) {
	var body io.Reader
	if payload != nil {
		body = bytes.NewReader(payload)
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, body)
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+token)
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("call google health: %w", err)
	}
	defer func() { _ = res.Body.Close() }()
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxBodyBytes))
	if err != nil {
		return nil, fmt.Errorf("read google health response: %w", err)
	}
	if res.StatusCode == http.StatusUnauthorized {
		return nil, connections.ErrGrantRevoked
	}
	if res.StatusCode == http.StatusForbidden && bytes.Contains(raw, []byte("MISSING_OAUTH_SCOPE")) {
		return nil, connections.ErrScopeMissing
	}
	if res.StatusCode < 200 || res.StatusCode > 299 {
		var envelope struct {
			Error struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		_ = json.Unmarshal(raw, &envelope)
		message, _, _ := strings.Cut(envelope.Error.Message, "\n")
		return nil, &apiError{Status: res.StatusCode, Message: message}
	}
	return raw, nil
}

type listQuery struct {
	DataType string
	Filter   string
	PageSize int
	MaxPages int
}

func (c *client) list(ctx context.Context, token string, q listQuery) ([]map[string]json.RawMessage, error) {
	var out []map[string]json.RawMessage
	pageToken := ""
	for i := 0; i < q.MaxPages; i++ {
		params := url.Values{"pageSize": {strconv.Itoa(q.PageSize)}}
		if q.Filter != "" {
			params.Set("filter", q.Filter)
		}
		if pageToken != "" {
			params.Set("pageToken", pageToken)
		}
		p, err := c.send(ctx, token, http.MethodGet, c.base+"/dataTypes/"+q.DataType+"/dataPoints?"+params.Encode(), nil)
		if err != nil {
			return nil, err
		}
		out = append(out, p.DataPoints...)
		pageToken = p.NextPageToken
		if pageToken == "" {
			break
		}
	}
	return out, nil
}

func civil(day time.Time) map[string]any {
	return map[string]any{
		"date": map[string]int{"year": day.Year(), "month": int(day.Month()), "day": day.Day()},
		"time": map[string]int{"hours": 0, "minutes": 0},
	}
}

func (c *client) rollup(ctx context.Context, token, dataType string, from, to time.Time) ([]map[string]json.RawMessage, error) {
	body := map[string]any{
		"range":            map[string]any{"start": civil(from), "end": civil(to)},
		"windowSizeDays":   1,
		"dataSourceFamily": "users/me/dataSourceFamilies/all-sources",
	}
	p, err := c.send(ctx, token, http.MethodPost, c.base+"/dataTypes/"+dataType+"/dataPoints:dailyRollUp", body)
	if err != nil {
		return nil, err
	}
	return p.RollupDataPoints, nil
}

func (c *client) exerciseTcx(ctx context.Context, token, name string) ([]byte, error) {
	id := name[strings.LastIndex(name, "/")+1:]
	return c.retry(ctx, token, http.MethodGet, c.base+"/dataTypes/exercise/dataPoints/"+url.PathEscape(id)+":exportExerciseTcx?alt=media", nil)
}
