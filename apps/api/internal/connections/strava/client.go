package strava

import (
	"aorta/internal/connections"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"
)

const (
	maxRetries   = 2
	maxBodyBytes = 16 << 20
)

type apiError struct {
	Status int
}

func (e *apiError) Error() string { return fmt.Sprintf("strava: status %d", e.Status) }

type client struct {
	base       string
	http       *http.Client
	retryDelay time.Duration
}

func (c *client) get(ctx context.Context, token, path string, dst any) error {
	for attempt := 0; ; attempt++ {
		err := c.once(ctx, token, path, dst)
		apiErr, ok := errors.AsType[*apiError](err)
		transient := ok && (apiErr.Status >= 500)
		if err == nil || !transient || attempt >= maxRetries {
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(c.retryDelay << attempt):
		}
	}
}

func (c *client) once(ctx context.Context, token, path string, dst any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.base+path, nil)
	if err != nil {
		return fmt.Errorf("build request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+token)
	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("call strava: %w", err)
	}
	defer func() { _ = res.Body.Close() }()
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxBodyBytes))
	if err != nil {
		return fmt.Errorf("read strava response: %w", err)
	}
	switch {
	case res.StatusCode == http.StatusUnauthorized:
		return connections.ErrGrantRevoked
	case res.StatusCode == http.StatusTooManyRequests:
		return connections.ErrRateLimited
	case res.StatusCode < 200 || res.StatusCode > 299:
		return &apiError{Status: res.StatusCode}
	}
	err = json.Unmarshal(raw, dst)
	if err != nil {
		return fmt.Errorf("decode strava response: %w", err)
	}
	return nil
}
