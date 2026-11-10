# Deployment and operations

## Install

```sh
cp .env.example .env
node scripts/setup-env.mjs
docker compose up --build -d
docker compose ps
```

Visit `http://localhost:8080`, or use the server address and set `APP_ORIGIN` accordingly before starting. Register the first account. To permit more accounts temporarily, set `ALLOW_REGISTRATION=true` and recreate the app; restore false afterward.

Compose starts PostgreSQL and Redis with health checks, runs the one-shot migration service, then starts the app and worker. Only the app port is published. Named volumes preserve the database, Redis state and photos. `GET /api/health` checks the database; the worker writes a heartbeat used by its container health check. Integration status shows last poll, success and sanitized error.

## Upgrade

Back up first. Update the source, then run `docker compose up --build -d`. The migration service must finish successfully. Check health and exercise login, a plant page and a photo. Review schema changes before rolling back: an old application may not support a new schema. Restore the pre-upgrade backup for a full rollback.

## Backup and restore

```sh
sh scripts/backup.sh ./backups
# Restore into a stopped app/worker; the script requires an explicit backup directory.
sh scripts/restore.sh ./backups/<backup-name>
```

Backup pauses the app and worker while capturing PostgreSQL and the upload volume, then restarts them. It writes a database dump and upload archive into a timestamped directory. Copy `.env` separately into secure encrypted storage; it contains signing/encryption keys and database credentials. Redis can be rebuilt; it is not the source of plant records.

Restoration stops writers, restores the database and uploads, then restarts the app/worker. Restore only trusted backups. Test restores periodically in a separate Compose project. Do not run `docker compose down -v` unless intentionally deleting all persistent data.

## Account recovery

```sh
docker compose exec -it app node apps/api/dist/cli.js reset-password --email you@example.com
```

Enter the new password at the hidden prompt. The command replaces the password hash and revokes refresh sessions. Never pass a password as a shell argument.

## Troubleshooting

Use `docker compose logs --tail=100 app worker migrate`. A failed migration prevents startup. A 403 on writes usually means APP_ORIGIN/CSRF configuration is wrong; reload the page after changing the origin. A 401 should lead to session refresh or login. Check upload volume permissions for photo failures. Tuya errors should identify region, authorization or unavailable devices without exposing secrets. If Redis is unavailable, manual journaling remains usable and polling resumes after recovery.
