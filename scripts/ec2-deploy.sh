#!/usr/bin/env bash
# Build, migrate, and restart the app on the EC2 host. Run from a checkout of the
# commit being deployed. The database password comes from Secrets Manager
# (DB_SECRET_ID in ENV_FILE). The instance role reads that secret.
set -euo pipefail


APP_DIR="${APP_DIR:-/opt/gradschoolportal}"
ENV_FILE="${ENV_FILE:-/etc/gradschoolportal.env}"
SERVICE="${SERVICE:-gradschoolportal}"
SHA="${SHA:?Set SHA to the commit to deploy.}"

cd "$APP_DIR"
git fetch origin
git checkout -f --detach "$SHA"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE. Put DB_SECRET_ID and the other production settings there."
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -z "${DB_SECRET_ID:-}" ]]; then
  echo "DB_SECRET_ID is missing from $ENV_FILE."
  exit 1
fi

npm ci --include=dev
npm run build
bash "$APP_DIR/scripts/with-db-secret.sh" npm run migrate
systemctl restart "$SERVICE"
systemctl is-active --quiet "$SERVICE"
echo "Deployed $SHA"
