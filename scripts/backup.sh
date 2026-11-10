#!/bin/sh
set -eu
root=${1:-./backups}
backup_dir="$root/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$backup_dir"
chmod 700 "$backup_dir"
# Resume writers even if a backup command fails.
trap 'docker compose start app worker >/dev/null' EXIT HUP INT TERM
docker compose stop app worker
docker compose exec -T db pg_dump -U plant -d plant_manager -Fc > "$backup_dir/database.dump"
docker compose run --rm --no-deps -T --user root --entrypoint tar app -C /app/storage -czf - . > "$backup_dir/uploads.tar.gz"
printf '%s\n' "Backup created in $backup_dir. Store .env separately and securely."
