package mcp

import (
	"context"
	"encoding/json"
	"slices"
)

var protocolVersions = []string{"2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"}

const serverInstructions = `Aorta holds the user's own health data synced from their watch (Google Health today): sleep, recovery, heart rate variability, resting heart rate, steps, heart zone minutes and workouts.
Start with get_today, then drill down with get_sleep, get_recovery, get_activity, list_workouts and get_workout. Scores go from 0 to 100. Periods are in days.
Everything is read-only. Answer as a coach: explain what the numbers mean for the user and what to do next, and say clearly when data is missing.`

func (s *Service) serverInfo() map[string]any {
	origin := s.origin
	return map[string]any{
		"name": "aorta", "title": "Aorta", "version": "1.0.0", "websiteUrl": origin,
		"description": "Your sleep, recovery, activity and workouts from Aorta.",
		"icons": []map[string]any{
			{"src": origin + "/icon-512.png", "mimeType": "image/png", "sizes": []string{"512x512"}},
			{"src": origin + "/icon.svg", "mimeType": "image/svg+xml", "sizes": []string{"any"}},
		},
	}
}

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type rpcResponse struct {
	ID     any
	Result any
	Error  *rpcError
}

func (r rpcResponse) MarshalJSON() ([]byte, error) {
	if r.Error != nil {
		return json.Marshal(struct {
			JSONRPC string    `json:"jsonrpc"`
			ID      any       `json:"id"`
			Error   *rpcError `json:"error"`
		}{"2.0", r.ID, r.Error})
	}
	return json.Marshal(struct {
		JSONRPC string `json:"jsonrpc"`
		ID      any    `json:"id"`
		Result  any    `json:"result"`
	}{"2.0", r.ID, r.Result})
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

const (
	rpcParseError     = -32700
	rpcInvalidRequest = -32600
	rpcMethodNotFound = -32601
	rpcInvalidParams  = -32602
)

func (s *Service) Dispatch(ctx context.Context, id Identity, req rpcRequest) *rpcResponse {
	if req.JSONRPC != "2.0" || req.Method == "" {
		return errorResponse(req.ID, rpcInvalidRequest, "invalid JSON-RPC request")
	}
	if len(req.ID) == 0 {
		return nil
	}
	var result any
	switch req.Method {
	case "initialize":
		var p struct {
			ProtocolVersion string `json:"protocolVersion"`
		}
		_ = json.Unmarshal(req.Params, &p)
		version := protocolVersions[0]
		if slices.Contains(protocolVersions, p.ProtocolVersion) {
			version = p.ProtocolVersion
		}
		result = map[string]any{
			"protocolVersion": version,
			"capabilities":    map[string]any{"tools": map[string]any{"listChanged": false}},
			"serverInfo":      s.serverInfo(),
			"instructions":    serverInstructions,
		}
	case "ping":
		result = map[string]any{}
	case "tools/list":
		result = map[string]any{"tools": toolDefinitions}
	case "tools/call":
		var p struct {
			Name      string          `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		}
		err := json.Unmarshal(req.Params, &p)
		if err != nil || p.Name == "" {
			return errorResponse(req.ID, rpcInvalidParams, "tools/call needs a tool name")
		}
		if !slices.ContainsFunc(toolDefinitions, func(t tool) bool { return t.Name == p.Name }) {
			return errorResponse(req.ID, rpcInvalidParams, "unknown tool: "+p.Name)
		}
		result = s.callTool(ctx, id, p.Name, p.Arguments)
	case "resources/list":
		result = map[string]any{"resources": []any{}}
	case "prompts/list":
		result = map[string]any{"prompts": []any{}}
	default:
		return errorResponse(req.ID, rpcMethodNotFound, "method not found: "+req.Method)
	}
	return &rpcResponse{ID: req.ID, Result: result}
}

func errorResponse(id json.RawMessage, code int, msg string) *rpcResponse {
	var rid any = json.RawMessage("null")
	if len(id) > 0 {
		rid = id
	}
	return &rpcResponse{ID: rid, Error: &rpcError{Code: code, Message: msg}}
}
