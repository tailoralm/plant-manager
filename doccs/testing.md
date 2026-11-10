# Testing and acceptance

`npm run check` checks shared/backend/frontend TypeScript and builds production assets. `npm test` runs domain/provider tests and PostgreSQL integration tests against `TEST_DATABASE_URL`. `npm run test:e2e` runs Playwright against a running real application and isolated database. See verification.md for executed results and environment limits.

Use a disposable Compose project for integration tests. Never point tests at a household database: test setup clears tables. The integration runner requires a database name containing `test`.

## Run locally

Start the development database and Redis using the development guide, then create disposable test databases once:

```sh
docker compose -f compose.yaml -f compose.dev.yaml exec -T db createdb -U plant plant_manager_test
docker compose -f compose.yaml -f compose.dev.yaml exec -T db createdb -U plant plant_manager_e2e
npm run check
npm test
npx playwright install chromium
npm run test:e2e
npm run docs:check
```

Playwright starts and stops its real API server automatically. It scans the dashboard in both themes with axe-core and exercises the entire care workflow at 1440px and 390px. It also asserts that the production stylesheet is applied and that mobile content does not overflow. Test databases are cleared and must never contain household data.

To verify installation and recovery using the built `plant-manager:local` image:

```sh
VERIFY_DISPOSABLE_DEPLOYMENT=true node scripts/verify-deployment.mjs
```

This creates the separate `plant-manager-verification` Compose project on port 18080, tests restart and backup/restore including photo hashes, and removes only that project’s temporary containers and volumes. The normal installation is not restored or cleared by this test.

## Required scenarios

- Concurrent first registrations create exactly one account when registration is closed. Refresh rotates once, replay fails, logout and password changes revoke sessions.
- Another user cannot read/change nested records, targets, photos or custom measurement types.
- Creation opens location history; moves close/open atomically; readings immediately before/at/after a move go to the correct plants. Delayed space readings use history.
- Retried ingestion yields one raw reading and one measurement per affected plant. Boolean/event/numeric mismatches fail.
- All threshold operators work. Repeated unhealthy readings do not duplicate active events. Healthy readings resolve; manual resolution allows later retrigger; old readings do not alter current state.
- Occupied spaces cannot be removed. Main photos must belong to the plant. Invalid/oversized uploads fail and valid files are private; deletion removes derivatives.
- Tuya fixtures verify canonical signing, token refresh, discovery, scaling, stale/offline handling and retry behavior without a live account.
- Browser flows register/login, create a space and plant, record care, move, comment, upload/view photos, create an alert, inspect charts and change theme at phone and desktop widths.
- Clean Compose startup migrates automatically. App/worker restart preserves data. Backup/restore reproduces records and photo files.

Manual review includes keyboard-only operation, visible focus, labelled forms, light/dark contrast, reduced motion, mobile safe areas, chart table alternatives and no content hidden behind navigation. Live Tuya hardware verification is separate from fixture correctness.
