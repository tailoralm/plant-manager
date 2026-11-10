# REST API

All application endpoints use `/api`; frontend navigation routes do not. See [OpenAPI](openapi.json) for the full contract. Responses use JSON, except photo upload/download and successful deletion (204). Lists return `{ items, page, page_size, total }`; default page size is 50, maximum 200. Timestamps must be ISO 8601 with a timezone. Unknown resources, including resources owned by another account, return 404.

Errors use `{ error: { code, message, fields? } }`. Common statuses: 400 invalid request, 401 expired/missing session, 403 forbidden/CSRF/closed registration, 404 missing resource, 409 conflict, 413 oversized upload, 429 rate limit, 502 provider failure and 503 dependency unavailable.

## Authentication

`GET /api/auth/status` returns registration availability and a CSRF token, also set in the readable `pm_csrf` cookie. Include it in `X-CSRF-Token` on POST/PATCH/DELETE and use same-origin cookies. Login/register set HttpOnly access and refresh cookies. Refresh rotates the refresh token. Logout clears cookies and revokes the session. Browser requests never read access or refresh token values.

```http
POST /api/plants
Content-Type: application/json
X-CSRF-Token: <token>

{"space_id":"<uuid>","title":"Fern","description":"Next to the window","species":"Nephrolepis exaltata"}
```

```http
POST /api/plants/<uuid>/measurements
Content-Type: application/json
X-CSRF-Token: <token>

{"measurement_type_id":"<uuid>","value":34,"recorded_at":"2026-11-01T09:00:00Z"}
```

Numeric types require finite numbers, boolean types require true/false, and event types require null. `source` is assigned by the server. Moving uses `POST /plants/:id/move` with `{ space_id }`. Main photo selection uses `PATCH /plants/:id` with an owned `main_photo_id` or null. Photo URLs are read-only and require authentication.

History filters use `from`, `to`, and `type` where applicable; plant lists accept `space_id`. Monitoring accepts `plant_id` (comma-separated identifiers for comparisons), `space_id`, `measurement_type`, `from`, `to`, and `granularity=hour|day`. The date range is bounded to one year. Numeric chart series include aggregate values and separate watering/photo event markers.

Tuya connect accepts region, client ID, client secret and linked user UID. Sensor forms use a numeric measurement type, target discriminator and ID, Tuya status code and scale (divide integer values by 10^scale). Provider secrets are never returned by status endpoints.
