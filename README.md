# Plant Manager

A private, self-hosted plant journal and monitoring application. Organize plants into spaces, record care, browse photos, compare measurements, configure alerts, and connect Tuya sensors.

## Start

```sh
cp .env.example .env
node scripts/setup-env.mjs
docker compose up --build -d
```

Open http://localhost:8080 and register your first account. Registration then closes automatically. Database and photo data survive container restarts. Tuya is optional: all manual features work without cloud credentials.

See the [documentation index](doccs/README.md), [deployment guide](doccs/deployment.md), and [user guide](doccs/user-guide.md). The original Portuguese requirements remain in `pages.md` and `plan.md` for reference; the maintained specification and software are English.

## Development and checks

Use Node 24.15+ and Docker Compose. See [development](doccs/development.md) for local database ports and test commands. The frontend is Angular, the API is Express, persistence is PostgreSQL through Knex, and BullMQ/Redis run sensor polling. No external hosting or image service is required.

## Verification

The production build, 28 domain/database tests, desktop/phone browser workflows, light/dark accessibility scans, and isolated Docker restart/backup/restore checks passed. See the [verification report](doccs/verification.md) for evidence and limits. Live Tuya hardware validation awaits account configuration.
