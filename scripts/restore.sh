#!/bin/sh
set -eu
backup_dir=${1:?Provide a backup directory containing database.dump and uploads.tar.gz}
test -f "$backup_dir/database.dump"
test -f "$backup_dir/uploads.tar.gz"
docker compose stop app worker
docker compose exec -T db pg_restore -U plant -d plant_manager --clean --if-exists --no-owner < "$backup_dir/database.dump"
# The upload root contains only application-managed files; replace it with the selected backup.
docker compose run --rm --no-deps -T --user root --entrypoint node app -e "const fs=require('fs');for(const name of fs.readdirSync('/app/storage'))fs.rmSync('/app/storage/'+name,{recursive:true,force:true});"
docker compose run --rm --no-deps -T --user root --entrypoint tar app -C /app/storage -xzf - < "$backup_dir/uploads.tar.gz"
docker compose run --rm --no-deps -T --user root --entrypoint chown app -R node:node /app/storage
docker compose start app worker
printf '%s\n' 'Database and photos restored.'
