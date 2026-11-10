# Delivery verification

Verified on November 1, 2026. All six phases are implemented. The original Portuguese input files were preserved; the application and maintained documentation are English.

| Check                                            | Result                                                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Production TypeScript and Angular build          | Passed, including lazy routes and shared contracts                                                      |
| Domain/provider and PostgreSQL integration tests | 28 passed                                                                                               |
| Real API browser workflows                       | Passed at 1440 × 1000 and 390 × 844                                                                     |
| Dashboard accessibility                          | axe-core WCAG A/AA scans passed in light and dark themes at both viewport sizes                         |
| Styles and responsive layout                     | Production CSS loads under CSP; sidebar/bottom navigation and absence of mobile overflow checked        |
| API documentation                                | OpenAPI 3.1 validates with 37 paths; local documentation links validate                                 |
| Dependency audit                                 | Zero known vulnerabilities in the resolved dependency set                                               |
| Docker image                                     | Production image builds with Node 24 and a lockfile-based production install                            |
| Existing database compatibility                  | Compiled migration runner successfully opens a database initialized from TypeScript migrations          |
| Fresh Compose installation                       | Passed with PostgreSQL, Redis, one-shot migrations, app and worker health checks                        |
| Restart persistence                              | Plant records and photo bytes survive app/worker restart                                                |
| Backup and restoration                           | Restores a changed plant record, its measurements/species, and deleted photo bytes; verified by SHA-256 |

The complete care workflow covers registration, login/logout, space and plant creation, numeric measurements, alert creation/triggering, comment creation/editing, photo upload/viewing/main-photo behavior, plant movement/history, monitoring tables, custom boolean measurement creation, sensor mapping and persistent theme changes. Regression tests cover refresh replay, registration concurrency, account boundaries, exact move-time attribution, delayed and duplicate readings, alert recovery/retriggering, omitted PATCH fields, cross-account photo access, main-photo ownership and oversized/invalid uploads.

The isolated recovery check uses only the temporary `plant-manager-verification` Compose project and removes its containers, volumes and backup artifacts afterward. It does not restore or clear the normal installation. The normal installation is left without a seeded user account so the owner can perform initial registration.

## Reproduce

Follow [testing](testing.md) for disposable database setup and commands. `npm run check`, `npm test`, `npm run test:e2e`, and `npm run docs:check` cover local checks. Build the image with `docker compose build app`, then run `VERIFY_DISPOSABLE_DEPLOYMENT=true node scripts/verify-deployment.mjs` for recovery validation.

## Verification limits

- Tuya request signing, token renewal, discovery, numeric mapping/scaling, offline handling and ingestion are tested with provider fixtures. A real Tuya account and hardware have not been configured or tested.
- Accessibility automation and browser review cover the delivered workflows; this is not a claim of a complete assistive-technology conformance audit. Real camera capture and swipe on physical phones remain device-dependent checks.
- The GitHub Actions workflow is provided; no remote repository push or hosted CI run was performed.
- Public hosting, email/push notifications, webhooks, email password recovery and offline synchronization remain explicitly deferred.
