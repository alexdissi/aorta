package health

import "aorta/internal/platform/httpx"

var ErrInvalidRange = httpx.Invalid("invalid_range", "Use from and to as YYYY-MM-DD, at most 400 days apart")
