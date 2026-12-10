#!/bin/sh
# Container start-up for the FlowBoard API.
#
# The old start command was `prisma migrate deploy && seed && node server`.
# With `&&`, one database problem (an expired free Render Postgres, a wrong
# DATABASE_URL, a database still booting) meant the web server never started,
# so the browser only ever saw "Cannot reach the FlowBoard API".
#
# Now migrations are retried, the demo seed is best-effort, and the server
# ALWAYS starts. If the database is still down, src/server.ts keeps retrying it
# and every request gets a clear HTTP 503 (see GET /health) instead of no answer.

MAX_ATTEMPTS="${MIGRATE_MAX_ATTEMPTS:-5}"

attempt=1
migrated=0
while [ "$attempt" -le "$MAX_ATTEMPTS" ]; do
  echo "[entrypoint] prisma migrate deploy (attempt $attempt/$MAX_ATTEMPTS)"
  if npx prisma migrate deploy; then
    migrated=1
    break
  fi
  sleep $((attempt * 3))
  attempt=$((attempt + 1))
done

if [ "$migrated" -eq 1 ]; then
  # The seed is idempotent (upserts and existence checks), so re-running it on
  # every deploy only fills in demo data that is missing.
  node dist/prisma/seed.js || echo "[entrypoint] WARNING: demo seed failed; starting the API anyway"
else
  echo "[entrypoint] ERROR: migrations failed after $MAX_ATTEMPTS attempts."
  echo "[entrypoint] Check DATABASE_URL. Free Render Postgres databases expire 30 days after creation."
  echo "[entrypoint] Starting the API anyway; it answers 503 until the database is reachable."
fi

# exec so the server receives SIGTERM directly and the graceful shutdown runs.
exec node dist/server.js
