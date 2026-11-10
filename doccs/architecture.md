# Architecture and decisions

The npm workspace contains `apps/web` (Angular SPA), `apps/api` (Express API and worker), and `packages/contracts` (shared validation and API types). Express serves the built SPA, `/api`, and authenticated photo URLs on one origin. PostgreSQL is authoritative; Redis stores BullMQ jobs. Files remain on the server upload volume.

```mermaid
flowchart LR
  Browser[Angular browser] --> App[Express API + SPA]
  App --> DB[(PostgreSQL)]
  App --> Files[Local photo volume]
  Worker[BullMQ worker] --> Redis[(Redis)]
  Worker --> Tuya[Tuya Cloud]
  Worker --> DB
```

## Decisions

- Angular 22 standalone pages, typed reactive forms and Material/CDK provide the client foundation. Chart.js renders charts with a separate HTML table.
- Express routes validate input and delegate persistence and transactional rules to repositories/services. Knex is a query builder, not an ORM. Migration identifiers remain stable across TypeScript source and compiled JavaScript, so development databases can be opened by production containers.
- The API and worker share measurement ingestion and alert evaluation. They commit the reading, measurement fan-out and alert changes together; Redis availability is not required for manual journaling.
- BullMQ periodically polls integrations, grouping requests by device. Retries use stable poll job identifiers. A database uniqueness constraint is the final deduplication boundary.
- A target assignment snapshot accompanies observations. Location fan-out uses the reading timestamp and history intervals.
- Sessions use JWT access cookies and rotated JWT refresh cookies with hashed database session tokens. Same-origin CSRF tokens protect mutations. No tokens are stored in browser localStorage.
- Photos are decoded and re-encoded with Sharp. Database records contain server-generated paths only. File cleanup is retried by the worker and on API startup.
- Tuya uses project credentials and a linked app user UID, with an allowlisted regional API host. The provider interface is injectable for fixture testing. No cloud hosting is part of delivery.

## Concurrency

Lock the registration bootstrap transaction. Lock plants while moving or inserting measurements; acquire fan-out plant locks in stable identifier order. Alert state changes occur under those locks and use a partial unique index. Refresh rotation is transactional. Each plant has at most one open location history row.
