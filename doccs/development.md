# Development

## Prerequisites and layout

Use Node 24.15+ (Angular 22 requires a newer Node version than the preinstalled 22.22.2), npm, and Docker with Compose. Install with `npm ci`. Do not change the host Node installation just to use the app: the production Docker build provides its own Node runtime.

```sh
cp .env.example .env
node scripts/setup-env.mjs
docker compose -f compose.yaml -f compose.dev.yaml up -d db redis
npm run migrate
APP_ORIGIN=http://localhost:4200 npm run dev
```

The Angular dev server proxies `/api` and `/static` to the API. Run the polling worker in a separate terminal with `npm run worker`. Root scripts also provide production builds, type checks, tests, optional demo seeding, and account recovery. Demo seeding creates records for an existing account only; it never creates a default password.

Use `npm run demo -- --email you@example.com` after registration to add example spaces and plants. Production starts with built-in measurement types only.

## Configuration

`.env.example` lists the complete runtime contract. `DATABASE_URL` and `REDIS_URL` select dependencies; Compose supplies internal hostnames. `APP_ORIGIN` must match the browser origin. `JWT_SECRET`, `CSRF_SECRET` and `ENCRYPTION_KEY` must be generated, never committed. `ALLOW_REGISTRATION` defaults false after bootstrap. `POLL_INTERVAL_SECONDS` defaults 300. `STORAGE_DIR` selects persistent uploads. `COOKIE_SECURE` is false for local HTTP and true behind HTTPS. `PORT` defaults 3000 inside the container, exposed as 8080.

## Changes

Validate shared schemas before adding endpoints. Keep ownership predicates inside repositories and business rules inside services. Write migrations rather than altering a database manually. Add meaningful tests for concurrency, ownership, temporal behavior or failure handling when these change. Update OpenAPI and affected user/operations documentation in the same change. Keep all new code and docs English.
