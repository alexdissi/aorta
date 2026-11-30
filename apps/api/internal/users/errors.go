package users

import "aorta/internal/platform/httpx"

var ErrUserNotFound = httpx.NotFound("user_not_found", "Account not found")
