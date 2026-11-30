package health

import "aorta/internal/platform/httpx"

var ErrWorkoutNotFound = httpx.NotFound("workout_not_found", "Workout not found")

var ErrInvalidRange = httpx.Invalid("invalid_range", "Use from and to as YYYY-MM-DD, at most 400 days apart")
