#!/usr/bin/env bash
set -euo pipefail
DB_URL="${1:-postgres://postgres:postgres@localhost:5432/hkstore_test}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGOPTIONS="-c client_min_messages=warning" psql "$DB_URL" -v ON_ERROR_STOP=1 -q -c "drop schema if exists store cascade; drop schema if exists extensions cascade; drop schema if exists public cascade; drop schema if exists auth cascade; drop schema if exists storage cascade; create schema public;"
psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$ROOT/local/bootstrap.sql"
for f in "$ROOT"/migrations/*.sql; do psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$f"; done
psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$ROOT/seed.sql"
