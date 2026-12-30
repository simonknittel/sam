#!/usr/bin/env bash
#
# Brings up the whole local stack for the checkout it is run from and leaves
# the dev server running. Idempotent: a second run reuses the containers and
# the seeded database, so it costs seconds.
#
#   bash .agents/skills/run-app/scripts/up.sh [--slot N] [--no-seed]
#
# Prints the URL to hand the user on the last lines, plus how to log in.
set -euo pipefail

SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CHECKOUT="$(git rev-parse --show-toplevel)"
cd "$CHECKOUT"

MAIN_CHECKOUT="$(git worktree list --porcelain | head -1 | cut -d' ' -f2-)"
SLOT=""
SEED=1

while [ $# -gt 0 ]; do
  case "$1" in
    --slot) SLOT="$2"; shift 2 ;;
    --no-seed) SEED=0; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

# ---------------------------------------------------------- Node.js version

# The dev server runs on the first `node` of the PATH. For development, only
# the major version must agree with .nvmrc.
REQUIRED_NODE_MAJOR="$(cut -d. -f1 "$CHECKOUT/pnpm-monorepo/.nvmrc")"
INSTALLED_NODE_MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
if [ "$INSTALLED_NODE_MAJOR" != "$REQUIRED_NODE_MAJOR" ]; then
  echo "Node.js $REQUIRED_NODE_MAJOR is necessary (pnpm-monorepo/.nvmrc), but the PATH has Node.js $INSTALLED_NODE_MAJOR. Run \`nvm install\` in pnpm-monorepo, and \`nvm alias default <version of .nvmrc>\` for new shells." >&2
  exit 1
fi

# ---------------------------------------------------------------- port slot

if [ "$CHECKOUT" = "$MAIN_CHECKOUT" ]; then
  SLOT=0
elif [ -z "$SLOT" ]; then
  # Reuse the slot this checkout already claimed, else take the lowest free one.
  if [ -f "$CHECKOUT/.env" ] && grep -q SAM_PSQL_PORT "$CHECKOUT/.env"; then
    SLOT=$(( $(grep SAM_PSQL_PORT "$CHECKOUT/.env" | cut -d= -f2) - 5432 ))
  else
    for candidate in $(seq 1 20); do
      ports="( sport = :$((3000 + candidate)) or sport = :$((5432 + candidate)) \
or sport = :$((6001 + candidate)) or sport = :$((9601 + candidate)) \
or sport = :$((5210 + candidate)) or sport = :$((9000 + candidate)) \
or sport = :$((4242 + candidate)) or sport = :$((4318 + candidate)) \
or sport = :$((3100 + candidate)) or sport = :$((5220 + candidate)) \
or sport = :$((7700 + candidate)) or sport = :$((5230 + candidate)) \
or sport = :$((5240 + candidate)) or sport = :$((5250 + candidate)) )"
      if [ -z "$(ss -ltn "$ports" | tail -n +2)" ]; then SLOT=$candidate; break; fi
    done
  fi
fi
[ -n "$SLOT" ] || { echo "no free port slot" >&2; exit 1; }

APP_PORT=$((3000 + SLOT))
PSQL_PORT=$((5432 + SLOT))
SOKETI_PORT=$((6001 + SLOT))
SOKETI_METRICS_PORT=$((9601 + SLOT))
COLLAB_PORT=$((5210 + SLOT))
RUSTFS_PORT=$((9000 + SLOT))
UNLEASH_PORT=$((4242 + SLOT))
OTEL_COLLECTOR_PORT=$((4318 + SLOT))
GRAFANA_PORT=$((3100 + SLOT))
RELAY_PORT=$((5220 + SLOT))
MEILISEARCH_PORT=$((7700 + SLOT))
API_PORT=$((5230 + SLOT))
AUTH_PORT=$((5240 + SLOT))
FAKE_DISCORD_PORT=$((5250 + SLOT))
echo "==> slot $SLOT (app :$APP_PORT, psql :$PSQL_PORT)"

# ------------------------------------------------------------------- config

# The .env files are often HARDLINKED to the main checkout's copies, so every
# write goes rm-then-create rather than truncating the inode in place — which
# would silently repoint the main stack at this checkout's database.
write_fresh() { rm -f "$1"; cat > "$1"; }

# Writes the KEY=value lines from stdin into an env file and keeps its other
# lines, for example SAM_GRAFANA_ADMIN_PASSWORD in the root .env.
set_env_lines() {
  local file="$1" lines keys kept=""
  lines="$(cat)"
  keys="$(printf '%s\n' "$lines" | cut -d= -f1 | paste -sd'|')"
  [ -f "$file" ] && kept="$(grep -vE "^($keys)=" "$file" || true)"
  { [ -n "$kept" ] && printf '%s\n' "$kept"; printf '%s\n' "$lines"; } | write_fresh "$file"
}

APP_ENV="$CHECKOUT/pnpm-monorepo/apps/app/.env"

if [ "$SLOT" -ne 0 ]; then
  set_env_lines "$CHECKOUT/.env" <<EOF
SAM_PSQL_PORT=$PSQL_PORT
SAM_SOKETI_PORT=$SOKETI_PORT
SAM_SOKETI_METRICS_PORT=$SOKETI_METRICS_PORT
SAM_COLLAB_PORT=$COLLAB_PORT
SAM_RUSTFS_PORT=$RUSTFS_PORT
SAM_UNLEASH_PORT=$UNLEASH_PORT
SAM_OTEL_COLLECTOR_PORT=$OTEL_COLLECTOR_PORT
SAM_GRAFANA_PORT=$GRAFANA_PORT
SAM_RELAY_PORT=$RELAY_PORT
SAM_MEILISEARCH_PORT=$MEILISEARCH_PORT
EOF

  write_fresh "$CHECKOUT/pnpm-monorepo/packages/database/.env" <<EOF
DATABASE_URL="postgresql://postgres:admin@localhost:$PSQL_PORT/db"
EOF

  [ -f "$APP_ENV" ] || { echo "missing $APP_ENV — copy it from $MAIN_CHECKOUT" >&2; exit 1; }

  # Rewrite whatever port each key currently carries, not the slot-0 default:
  # otherwise a second run with a different --slot, or an .env copied from
  # another worktree, silently leaves the app pointing at the other stack.
  PATCHED="$(sed -E \
    -e "s|^(DATABASE_URL=.*localhost:)[0-9]+|\1$PSQL_PORT|" \
    -e "s|^(NEXTAUTH_URL=.*localhost:)[0-9]+|\1$APP_PORT|" \
    -e "s|^(APP_BASE_URL=.*localhost:)[0-9]+|\1$APP_PORT|" \
    -e "s|^(S3_ENDPOINT=.*localhost:)[0-9]+|\1$RUSTFS_PORT|" \
    -e "s|^(S3_PUBLIC_URL=.*localhost:)[0-9]+|\1$RUSTFS_PORT|" \
    -e "s|^(UNLEASH_SERVER_API_URL=.*localhost:)[0-9]+|\1$UNLEASH_PORT|" \
    -e "s|^(COLLAB_URL=.*localhost:)[0-9]+|\1$COLLAB_PORT|" \
    -e "s|^(OTEL_EXPORTER_OTLP_ENDPOINT=.*localhost:)[0-9]+|\1$OTEL_COLLECTOR_PORT|" \
    -e "s|^(PUSHER_CHANNELS_PORT=\")[0-9]+|\1$SOKETI_PORT|" \
    -e "s|^(STATISTICS_GRAFANA_URL=.*127\.0\.0\.1:)[0-9]+|\1$GRAFANA_PORT|" \
    -e "s|^(RELAY_URL=.*localhost:)[0-9]+|\1$RELAY_PORT|" \
    -e "s|^(API_URL=.*localhost:)[0-9]+|\1$API_PORT|" \
    -e "s|^(API_PUBLIC_URL=.*localhost:)[0-9]+|\1$API_PORT|" \
    -e "s|^(AUTH_PUBLIC_URL=.*localhost:)[0-9]+|\1$AUTH_PORT|" \
    -e "s|^(MEILISEARCH_URL=.*127\.0\.0\.1:)[0-9]+|\1$MEILISEARCH_PORT|" \
    "$APP_ENV")"
  printf '%s\n' "$PATCHED" | write_fresh "$APP_ENV"

  # Not present in the main checkout's .env; the app defaults to 6001.
  grep -q '^PUSHER_CHANNELS_PORT=' "$APP_ENV" \
    || printf '\nPUSHER_CHANNELS_PORT="%s"\n' "$SOKETI_PORT" >> "$APP_ENV"

  # The issuer of the OAuth server and of the connection tokens of the relay
  # service. Without it, the app defaults to port 3000, and an OAuth client
  # (an MCP client, the desktop companion) refuses the metadata of a
  # different slot, because its issuer is a different address.
  grep -q '^APP_BASE_URL=' "$APP_ENV" \
    || printf '\nAPP_BASE_URL="http://localhost:%s"\n' "$APP_PORT" >> "$APP_ENV"

  grep -qE "^NEXTAUTH_URL=\"?http://localhost:$APP_PORT" "$APP_ENV" \
    || { echo "NEXTAUTH_URL in $APP_ENV is not http://localhost:$APP_PORT — auth callbacks would break; fix it by hand" >&2; exit 1; }
fi

# The local Grafana of the statistics page. In the main checkout, the append
# keeps the inode: hardlinked copies get the line too, and the up.sh run of
# their worktree changes the port.
if [ -f "$APP_ENV" ] && ! grep -q '^STATISTICS_GRAFANA_URL=' "$APP_ENV"; then
  printf '\nSTATISTICS_GRAFANA_URL="http://127.0.0.1:%s"\n' "$GRAFANA_PORT" >> "$APP_ENV"
fi

# The relay service of the Remote Control Program. The same append as above.
if [ -f "$APP_ENV" ] && ! grep -q '^RELAY_URL=' "$APP_ENV"; then
  printf '\nRELAY_URL="ws://localhost:%s"\n' "$RELAY_PORT" >> "$APP_ENV"
fi

# The API service. The same append as above.
if [ -f "$APP_ENV" ] && ! grep -q '^API_URL=' "$APP_ENV"; then
  printf '\nAPI_URL="http://localhost:%s"\nAPI_SERVICE_CREDENTIAL="insecure-dev-api-service-credential"\n' "$API_PORT" >> "$APP_ENV"
fi

# The public addresses of the API service and of the authentication service. The
# same append as above.
if [ -f "$APP_ENV" ] && ! grep -q '^AUTH_PUBLIC_URL=' "$APP_ENV"; then
  printf '\nAPI_PUBLIC_URL="http://localhost:%s"\nAUTH_PUBLIC_URL="http://localhost:%s"\n' "$API_PORT" "$AUTH_PORT" >> "$APP_ENV"
fi

# The search index. The same append as above. The hits by meaning are off,
# because they need a large language model (see the search section of
# docs/development/setup-local-machine.md).
if [ -f "$APP_ENV" ] && ! grep -q '^MEILISEARCH_URL=' "$APP_ENV"; then
  printf '\nMEILISEARCH_URL="http://127.0.0.1:%s"\nMEILISEARCH_SEARCH_KEY="sam-insecure-meilisearch-master-key"\nMEILISEARCH_DISABLE_MEANING="1"\n' "$MEILISEARCH_PORT" >> "$APP_ENV"
fi

# Grafana and the relay service verify the tokens of the app with the public
# key of EMBED_JWT_PRIVATE_KEY and the issuer of the app, and accept only the
# origin of the app.
APP_ENV_LINES="$(node "$SCRIPTS_DIR/app-env.mjs" "$APP_ENV")"
printf '%s\nSAM_APP_ORIGIN=http://localhost:%s\n' "$APP_ENV_LINES" "$APP_PORT" \
  | set_env_lines "$CHECKOUT/.env"

# ------------------------------------------------------------------ install

# The postinstall steps (Prisma client generation, `next typegen`) are what
# keep the app and tsc from failing with hundreds of bogus errors.
if [ ! -d "$CHECKOUT/pnpm-monorepo/node_modules" ]; then
  echo "==> installing dependencies (fresh checkout, ~45s)"
  ( cd "$CHECKOUT/pnpm-monorepo" && pnpm install )
fi

# ------------------------------------------------------------------- docker

echo "==> starting containers"
if [ "$SLOT" -eq 0 ]; then
  # Deliberately `docker start` and not `docker compose up`: the main stack
  # stays as it is. Only a changed psql image in compose.yml gets a
  # recreation, which keeps the data (see the database section of
  # docs/development/setup-local-machine.md).
  PSQL_IMAGE="$(docker compose config --images psql)"
  if [ "$(docker inspect -f '{{.Config.Image}}' sam-psql-1 2>/dev/null || true)" != "$PSQL_IMAGE" ]; then
    echo "==> recreating psql with the image of compose.yml (the data stays)"
    PSQL_LOG="$(mktemp /tmp/sam-psql-XXXXXX.log)"
    if ! docker compose up --detach psql >"$PSQL_LOG" 2>&1; then
      echo "the recreation of psql failed; log: $PSQL_LOG" >&2
      tail -20 "$PSQL_LOG" >&2
      exit 1
    fi
  fi
  docker start sam-psql-1 sam-soketi-1 sam-sam-collab-1 sam-rustfs-1 sam-unleash-1 >/dev/null
  # Only exists after someone worked on tracing here
  # (`docker compose up -d otel-collector`), thus never fatal.
  docker start sam-otel-collector-1 >/dev/null 2>&1 || true
else
  # --build is ~2s once the layers are cached and guarantees the collab image
  # comes from THIS checkout's source, so it is not worth making conditional.
  # The relay service starts after the migrations (see below).
  mapfile -t SERVICES < <(docker compose config --services | grep -vx sam-relay)
  COMPOSE_LOG="$(mktemp /tmp/sam-compose-XXXXXX.log)"
  if ! docker compose up -d --build "${SERVICES[@]}" >"$COMPOSE_LOG" 2>&1; then
    echo "docker compose up failed; log: $COMPOSE_LOG" >&2
    tail -30 "$COMPOSE_LOG" >&2
    exit 1
  fi
fi

# TCP and not the Unix socket: the temporary server of the first start of a
# new data folder answers only on the socket, while it runs the init scripts.
for attempt in $(seq 1 60); do
  docker compose exec -T psql pg_isready --host 127.0.0.1 -U postgres >/dev/null 2>&1 && break
  [ "$attempt" -eq 60 ] && { echo "postgres did not become ready" >&2; exit 1; }
  sleep 1
done

psql_local() { docker compose exec -T psql psql -X -U postgres -d db "$@"; }

# The database keeps the version of TimescaleDB of an earlier image until this
# update (see the database section of docs/development/setup-local-machine.md).
# TimescaleDB wants the update as the first command of a new session, thus
# the check has its own session.
if [ -n "$(psql_local -tAc "SELECT 1 FROM pg_extension AS installed JOIN pg_available_extensions AS available ON available.name = installed.extname WHERE installed.extname = 'timescaledb' AND installed.extversion <> available.default_version")" ]; then
  echo "==> updating the extension timescaledb"
  psql_local --set ON_ERROR_STOP=1 -qc "ALTER EXTENSION timescaledb UPDATE"
fi

if [ "$SLOT" -eq 0 ]; then
  # `up` and not `docker start`: it makes the containers in a main
  # checkout that is older than them, and applies a changed root .env.
  # --no-deps keeps psql as it is (see above). Compose waits until
  # grafana-bootstrap made the database role, thus before the migrations.
  GRAFANA_LOG="$(mktemp /tmp/sam-grafana-XXXXXX.log)"
  if ! docker compose up -d --no-deps grafana-bootstrap grafana meilisearch >"$GRAFANA_LOG" 2>&1; then
    echo "the start of grafana or meilisearch failed; log: $GRAFANA_LOG" >&2
    tail -20 "$GRAFANA_LOG" >&2
    exit 1
  fi
fi

# --------------------------------------------------------------------- seed

if [ "$SLOT" -ne 0 ] && [ "$SEED" -eq 1 ]; then
  if [ "$(psql_local -tAc "SELECT to_regclass('public.\"User\"') IS NOT NULL")" != "t" ]; then
    echo "==> seeding from the main checkout's database"
    MAIN_PSQL_WAS_RUNNING="$(docker inspect -f '{{.State.Running}}' sam-psql-1)"
    docker start sam-psql-1 >/dev/null
    until docker exec sam-psql-1 pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
    # grafana-bootstrap made the schema `statistics` already. The dump leaves
    # out the extension timescaledb and the chunks of the hypertables, and
    # the statements of print-hypertable-statements.sql make the hypertables
    # again (see docs/development/mirror-database.md).
    HYPERTABLE_STATEMENTS="$(docker exec -i sam-psql-1 psql -X -U postgres -d db --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 \
      < "$CHECKOUT/scripts/print-hypertable-statements.sql")"
    docker exec sam-psql-1 pg_dump -U postgres --exclude-extension=timescaledb --exclude-schema=_timescaledb_internal db \
      | sed 's/^CREATE SCHEMA statistics;$/CREATE SCHEMA IF NOT EXISTS statistics;/' \
      | psql_local -q >/dev/null
    # The documentation of psql gives --single-transaction only with
    # --command or --file, thus --file=- for the statements on stdin
    printf '%s\n' "$HYPERTABLE_STATEMENTS" \
      | psql_local --quiet --single-transaction --set ON_ERROR_STOP=1 --file=- >/dev/null
    # The dump is the only reason to start the database of the main checkout
    if [ "$MAIN_PSQL_WAS_RUNNING" != "true" ]; then
      docker stop sam-psql-1 >/dev/null
    fi
  else
    echo "==> database already seeded, skipping"
  fi
fi

# The seed dump carries whatever schema the main checkout's DB had, which is
# regularly behind the branch — so migrate on every run, in every checkout.
echo "==> applying pending migrations"
MIGRATE_LOG="$(mktemp /tmp/sam-migrate-XXXXXX.log)"
if ( cd "$CHECKOUT/pnpm-monorepo/packages/database" && pnpm exec prisma migrate deploy ) >"$MIGRATE_LOG" 2>&1; then
  tail -1 "$MIGRATE_LOG"
else
  echo "prisma migrate deploy failed; log: $MIGRATE_LOG" >&2
  tail -20 "$MIGRATE_LOG" >&2
  exit 1
fi

# ------------------------------------------------------------- search index

# After the migrations. The app works without the search index (the searches
# show an error), thus a failure only warns.
echo "==> filling the search index"
SEARCH_LOG="$(mktemp /tmp/sam-search-XXXXXX.log)"
if ! ( cd "$CHECKOUT/pnpm-monorepo/apps/scripts" \
  && DATABASE_URL="postgresql://postgres:admin@localhost:$PSQL_PORT/db" \
    MEILISEARCH_URL="http://127.0.0.1:$MEILISEARCH_PORT" \
    pnpm exec tsx src/search/synchronize-search-index.ts ) >"$SEARCH_LOG" 2>&1; then
  echo "WARNING: the search index is not filled; log: $SEARCH_LOG" >&2
fi

# -------------------------------------------------------------------- relay

# After the migrations, thus the relay service finds its tables. --no-deps
# keeps psql as it is (see above), and --build takes the image from the
# source of this checkout. The app works without the relay service (the
# browser runtime then works only on the machine), thus a failure only warns.
echo "==> starting the relay service"
RELAY_LOG="$(mktemp /tmp/sam-relay-XXXXXX.log)"
RELAY_STATUS=""
if docker compose up -d --build --no-deps sam-relay >"$RELAY_LOG" 2>&1; then
  for _ in $(seq 1 30); do
    RELAY_STATUS=$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$RELAY_PORT/health" || true)
    [ "$RELAY_STATUS" = "200" ] && break
    # A relay service that exited does not come back (restart: no)
    [ -n "$(docker compose ps --quiet --status running sam-relay)" ] || break
    sleep 1
  done
fi
if [ "$RELAY_STATUS" != "200" ]; then
  docker compose logs --tail 20 sam-relay >>"$RELAY_LOG" 2>&1 || true
  echo "WARNING: the relay service does not answer on :$RELAY_PORT/health; log: $RELAY_LOG" >&2
fi

# ------------------------------------------------------------- port owners

# A server already on a port of the slot is only ours if it runs from this
# checkout — anything else would hand the user a different branch's code.
# Succeeds for a server of this checkout, fails for a free port, and stops the
# script for a different process.
runs_from_checkout() {
  local port="$1" listener listener_pid listener_cwd=""
  listener="$(ss -ltnp "( sport = :$port )" 2>/dev/null | tail -n +2)"
  [ -n "$listener" ] || return 1
  listener_pid="$(printf '%s' "$listener" | grep -oE 'pid=[0-9]+' | head -1 | cut -d= -f2 || true)"
  [ -n "$listener_pid" ] && listener_cwd="$(readlink -f "/proc/$listener_pid/cwd" 2>/dev/null || true)"
  case "$listener_cwd" in
    "$CHECKOUT" | "$CHECKOUT"/*) return 0 ;;
    *)
      echo "port $port is held by ${listener_cwd:-a process this script cannot identify}," >&2
      echo "not by this checkout. Stop it or pass --slot N." >&2
      exit 1 ;;
  esac
}

# ------------------------------------- API service, authentication service

# Starts a script of a host from the source with a restart on each change, not
# from its image. The host loads the build of the workspace packages, like the
# app. The last argument is a URL that answers when the host is ready.
start_host() {
  local name="$1" directory="$2" script="$3" ready_url="$4" log status=""
  log="$(mktemp /tmp/sam-host-XXXXXX.log)"
  echo "==> starting the $name"
  ( cd "$CHECKOUT/pnpm-monorepo/apps/$directory" \
    && setsid --fork pnpm run "$script" >"$log" 2>&1 </dev/null )
  for _ in $(seq 1 30); do
    status=$(curl -s -o /dev/null -w '%{http_code}' "$ready_url" || true)
    [ "$status" = "200" ] && break
    sleep 1
  done
  [ "$status" = "200" ] || { echo "the $name failed to start; log: $log" >&2; tail -20 "$log" >&2; exit 1; }
  echo "    log: $log"
}

if runs_from_checkout "$API_PORT"; then
  echo "==> API service already running"
else
  # The same services as the app. Not the AWS_* variables: the only event bus
  # is the production bus.
  write_fresh "$CHECKOUT/pnpm-monorepo/apps/api/.env" <<EOF
PORT="$API_PORT"
DATABASE_URL="postgresql://postgres:admin@localhost:$PSQL_PORT/db"
APP_BASE_URL="http://localhost:$APP_PORT"
$(grep -E '^(API_SERVICE_CREDENTIAL|API_PUBLIC_URL|AUTH_PUBLIC_URL|EMBED_JWT_PRIVATE_KEY|DISCORD_(TOKEN|GUILD_ID|API_BASE_URL)|(S3|PUSHER_CHANNELS|COLLAB|RELAY|MEILISEARCH)_[A-Z_]+|UNLEASH_SERVER_API_(URL|TOKEN))=' "$APP_ENV")
EOF
  start_host "API service" api dev "http://localhost:$API_PORT/health"
fi

AUTH_ENV="$CHECKOUT/pnpm-monorepo/apps/auth/.env"
if runs_from_checkout "$AUTH_PORT"; then
  echo "==> authentication service already running"
else
  # The key stays the same, thus the connected clients keep their access
  AUTH_SIGNING_KEYS="$(sed -n 's/^AUTH_SIGNING_KEYS="\(.*\)"$/\1/p' "$AUTH_ENV" 2>/dev/null || true)"
  [ -n "$AUTH_SIGNING_KEYS" ] || AUTH_SIGNING_KEYS="$(openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 2>/dev/null | openssl base64 -A)"
  write_fresh "$AUTH_ENV" <<EOF
PORT="$AUTH_PORT"
DATABASE_URL="postgresql://postgres:admin@localhost:$PSQL_PORT/db"
APP_BASE_URL="http://localhost:$APP_PORT"
AUTH_PUBLIC_URL="http://localhost:$AUTH_PORT"
API_PUBLIC_URL="http://localhost:$API_PORT"
AUTH_SIGNING_KEYS="$AUTH_SIGNING_KEYS"
AUTH_COOKIE_KEYS="insecure-dev-cookie-key-with-32-characters"
FAKE_DISCORD_PORT="$FAKE_DISCORD_PORT"
DISCORD_API_BASE_URL="http://localhost:$FAKE_DISCORD_PORT/api/v10"
DISCORD_AUTHORIZATION_URL="http://localhost:$FAKE_DISCORD_PORT/oauth2/authorize"
DISCORD_CLIENT_ID="fake"
DISCORD_CLIENT_SECRET="fake"
DISCORD_GUILD_ID="fake"
UNLEASH_SERVER_API_URL="http://localhost:$UNLEASH_PORT/api"
UNLEASH_SERVER_API_TOKEN="default:development.sam-insecure-api-token"
EOF
  start_host "authentication service" auth dev "http://localhost:$AUTH_PORT/health"
fi

if runs_from_checkout "$FAKE_DISCORD_PORT"; then
  echo "==> fake Discord already running"
else
  start_host "fake Discord" auth fake-discord "http://localhost:$FAKE_DISCORD_PORT/"
fi

# --------------------------------------------------------------- dev server

# Next must not fall through to another port, since NEXTAUTH_URL is pinned.
if runs_from_checkout "$APP_PORT"; then
  echo "==> dev server already running"
else
  echo "==> starting the dev server"
  LOG="$(mktemp /tmp/sam-dev-XXXXXX.log)"
  # `setsid --fork` and not `nohup … &`: a plain background job stays a child of
  # this script, which then blocks on it and never returns — the whole point of
  # the script is that the caller gets its shell back.
  ( cd "$CHECKOUT/pnpm-monorepo/apps/app" \
    && PORT="$APP_PORT" setsid --fork pnpm run dev >"$LOG" 2>&1 </dev/null )
  for _ in $(seq 1 180); do
    grep -qE "Ready in|EADDRINUSE|Error:" "$LOG" 2>/dev/null && break
    sleep 1
  done
  grep -q "Ready in" "$LOG" || { echo "dev server failed to start; log: $LOG" >&2; tail -20 "$LOG" >&2; exit 1; }
  echo "    log: $LOG"
fi

STATUS=$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$APP_PORT/")
[ "$STATUS" = "200" ] || { echo "smoke check returned $STATUS" >&2; exit 1; }

echo
echo "READY: http://localhost:$APP_PORT"
echo "login: 'Dev login' at the top of the login page (see Sessions in SKILL.md)"
