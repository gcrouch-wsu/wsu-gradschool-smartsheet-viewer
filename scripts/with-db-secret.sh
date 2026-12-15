#!/usr/bin/env bash
# Load DATABASE_URL from the RDS secret, then run the given command.
# The instance IAM role calls Secrets Manager. The password is not written to disk.
set -euo pipefail

if [[ -z "${DB_SECRET_ID:-}" ]]; then
  echo "DB_SECRET_ID is not set. Set it to the RDS secret name or ARN."
  exit 1
fi

secret_json=$(aws secretsmanager get-secret-value \
  --secret-id "$DB_SECRET_ID" \
  --query SecretString \
  --output text)

DATABASE_URL=$(printf '%s' "$secret_json" | node -e '
const fs = require("fs");
const secret = JSON.parse(fs.readFileSync(0, "utf8"));
const user = encodeURIComponent(secret.username || "");
const password = encodeURIComponent(secret.password || "");
const host = secret.host || process.env.DB_HOST || "";
const port = secret.port || process.env.DB_PORT || 5432;
const db = secret.dbname || secret.dbName || process.env.DB_NAME || "";
if (!user || !password || !host || !db) {
  console.error("Secret is missing username, password, host, or dbname.");
  process.exit(1);
}
process.stdout.write(`postgresql://${user}:${password}@${host}:${port}/${db}?sslmode=verify-full`);
')

export DATABASE_URL

if [[ -z "${APP_SECRET_ID:-}" ]]; then
  echo "APP_SECRET_ID is not set. Set it to the app Secrets Manager secret name or ARN."
  exit 1
fi

app_secret_json=$(aws secretsmanager get-secret-value \
  --secret-id "$APP_SECRET_ID" \
  --query SecretString \
  --output text)

while IFS= read -r -d '' key && IFS= read -r -d '' val; do
  export "$key=$val"
done < <(printf '%s' "$app_secret_json" | node -e '
  const fs = require("fs");
  const secret = JSON.parse(fs.readFileSync(0, "utf8"));
  for (const [k, v] of Object.entries(secret)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) || v === null || v === undefined) continue;
    process.stdout.write(`${k}\0${String(v)}\0`);
  }
')

exec "$@"
