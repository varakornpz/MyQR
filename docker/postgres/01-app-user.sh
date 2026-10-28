#!/bin/sh
set -eu
# APP password is intentionally URL-safe for DATABASE_URL and SQL interpolation.
case "$POSTGRES_APP_PASSWORD" in
  ''|*[!a-zA-Z0-9_-]*) echo 'Use a URL-safe POSTGRES_PASSWORD (letters, digits, _ or -)' >&2; exit 1;;
esac
if [ "${#POSTGRES_APP_PASSWORD}" -lt 24 ]; then echo 'POSTGRES_PASSWORD must be at least 24 characters' >&2; exit 1; fi
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<EOSQL
CREATE ROLE qr LOGIN PASSWORD '$POSTGRES_APP_PASSWORD' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER DATABASE my_qr OWNER TO qr;
ALTER SCHEMA public OWNER TO qr;
EOSQL
