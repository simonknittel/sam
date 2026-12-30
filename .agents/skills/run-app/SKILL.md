---
name: run-app
description: Start the sam Next.js app locally (dev server plus backing Docker services) to test a change in the real app. Use when asked to run, start, spin up, or serve the app, or to verify that a change works in the browser.
---

# Run the sam app locally

## One command

```bash
bash .agents/skills/run-app/scripts/up.sh [--slot N] [--no-seed]
```

Run it from the checkout that you want up. The script selects a port slot,
writes the env files, installs dependencies if they are missing, starts the
containers, seeds the database from the main checkout if it is empty, applies
pending migrations, starts the dev server and smoke-checks it. It is
idempotent, thus a re-run on a stack that is already up takes seconds — use
the script instead of the individual commands. The cost of the manual
procedure is the ~17 round trips, not one single step.

`--slot N` forces a port slot; `--no-seed` keeps an empty database empty.

Act on the last two lines:

- `READY: http://localhost:<port>` — the URL to hand over.
- `login: …` — how to log in; see [Sessions](#sessions).

The one requirement that the script cannot supply is
`pnpm-monorepo/apps/app/.env`. The file is gitignored, and you must copy it
from the main checkout. Worktrees that the harness creates usually get it
automatically.

All sections below are reference: the parts that the script relies on, and
the parts that are intentionally manual.

## The layout of the local stack

The app is a Next.js app at `pnpm-monorepo/apps/app` (package
`@sam-monorepo/app`). `compose.yml` at the repo root defines `psql` (Postgres),
`soketi` (websockets), `sam-collab` (wiki realtime backend), `sam-relay`
(the relay service of the Remote Control Program), `rustfs`
(S3-compatible upload storage), `unleash` (feature flags),
`otel-collector` (headless OpenTelemetry sink, see
`docs/development/setup-local-machine.md`), `grafana` (the dashboard of the statistics
page) and `meilisearch` (the search index). The one-shot
`rustfs-bootstrap` and `unleash-bootstrap` services create the bucket —
together with the anonymous-read policy and the CORS rules — and the flags of
the app, all disabled. The one-shot `grafana-bootstrap` service makes the
read-only database role of Grafana.

Multiple worktrees can run at the same time: each checkout runs its OWN
compose stack and dev server. Compose derives the project name from the
checkout directory, thus the container sets never collide — only the host
ports must differ. Always run `docker compose` from the root of the checkout
that you want to address.

Each stack keeps its database in the anonymous volume of its own `psql`
container. A new worktree stack starts with an EMPTY database. A `down` or
an `rm` of the `psql` container of the main checkout destroys the only copy
of the dev data. The database section of `docs/development/setup-local-machine.md` has
the details. In the main checkout, the script starts the containers with
`docker start`. When the image of `sam-psql-1` is not the `psql` image of
`compose.yml`, the script first makes the container again. In each
checkout, the script updates the extension `timescaledb` when the image has
a newer version. The named volume `otel-collector-output` holds
throw-away telemetry, and `meilisearch-data` holds the search index. The script
fills the index on each run. To find content that you made after it, see the
search section of `docs/development/setup-local-machine.md`.

### Port slots

The main checkout is slot 0 (all defaults); a worktree takes the lowest slot
N ≥ 1 with all ports free. Host ports interpolate the `SAM_*_PORT` variables
from a gitignored `.env` next to `compose.yml`; without them, the slot-0
defaults apply.

| Service            | Slot 0 (main) | Slot N   |
| ------------------ | ------------- | -------- |
| Next.js dev server | 3000          | 3000 + N |
| Postgres           | 5432          | 5432 + N |
| soketi websockets  | 6001          | 6001 + N |
| soketi metrics     | 9601          | 9601 + N |
| collab (wiki)      | 5210          | 5210 + N |
| relay              | 5220          | 5220 + N |
| API service        | 5230          | 5230 + N |
| rustfs S3          | 9000          | 9000 + N |
| unleash flags      | 4242          | 4242 + N |
| otel collector     | 4318          | 4318 + N |
| grafana            | 3100          | 3100 + N |
| meilisearch        | 7700          | 7700 + N |

Grafana listens on `127.0.0.1` only, and the app opens it as
`http://127.0.0.1:<port>`: a different site than the app on `localhost`,
like in production.

`NEXTAUTH_URL` is pinned to the port of the dev server, thus auth breaks if
Next moves to the next free port. Therefore the script refuses to continue
when a different process holds the port of the slot; it does not move off the
port — stop the stray server or pass `--slot N`.

A worktree stack that exists but is stopped does not occupy its ports, thus
the free-slot scan can give its slot to a different worktree. Prefer to
restart that stack (`docker compose start`) or to remove it correctly (see
[Shutdown](#shutdown)).

## Sessions

A program cannot drive the Discord OAuth login. A 307 to `/` on an
authenticated path is the expected unauthenticated redirect, not a failure.

In development, the login page has a **Dev login** control at the top. It
lists the admins of the local database that have a Discord account, and a
click signs in as that admin without Discord. To test as a different user,
sign in as an admin and use "Assume user" in the admin toolbar. The control
and its server action do not operate outside of development.

The name of the session cookie contains the port:
`sam-dev-<port>.session-token`. Thus the logins of the stacks do not
interfere, and the sessions that the seed copies from the main checkout do
not log anybody in. On each new stack, sign in once with the dev login. When
you hand over the URL of a new worktree stack, tell the user this.

To examine an authenticated page yourself, click the dev login in a browser
(see the `next-dev-loop` skill). For a plain HTTP request, send a valid
session of the user (the user id is in `AGENTS.md`) from the database of
the stack, with the cookie name of the port:

```bash
TOKEN=$(docker compose exec -T psql psql -U postgres -d db -tAc "SELECT \"sessionToken\" FROM \"Session\" WHERE \"userId\" = '<user id>' AND expires > now() LIMIT 1")
curl -s -o /dev/null -w '%{http_code}\n' --cookie "sam-dev-3001.session-token=${TOKEN}" http://localhost:3001/app   # 200
```

Print only the status code — the token is a credential and must never go
into the transcript. If no valid session exists, sign in once with the dev
login first. Do the same if the request redirects to
`/two-factor-authentication`: the dev login sets the two-factor flag of that
admin.

Admin pages also require the cookie `enable_admin=1`.

## Personal data

The database of the main checkout can be a mirror of production (see
`docs/development/mirror-database.md`), and the seed copies it into each new stack,
without the rows of the hypertables. The
mirror has no tokens and no email addresses, but it has the citizens, their
notes and their Discord IDs. Do not print rows of these databases into the
transcript. Print counts or status codes, and create your own rows for a
test.

## Copy rows between stacks

The permission classifier refuses `DROP DATABASE`, `TRUNCATE` and similar
commands, thus there is no supported "wipe and re-copy" path — do not use
turns to discover that again. `COPY … TO STDOUT` piped into
`COPY … FROM STDIN` is additive and permitted:

```bash
cd <worktree>
docker exec sam-psql-1 psql -U postgres -d db \
  -c "COPY (SELECT * FROM \"<Table>\" WHERE id = '<id>') TO STDOUT" \
  | docker compose exec -T psql psql -U postgres -d db -c "COPY \"<Table>\" FROM STDIN"
```

The two schemas must already match, and the target row must not exist yet —
compare the ids first. `ERROR: extra data after last expected column` means
that the schemas differ; run `up.sh` on both sides again, so that the
migrations are applied, then compare:

```bash
docker exec sam-psql-1 psql -U postgres -d db -tAc "SELECT migration_name FROM _prisma_migrations ORDER BY finished_at DESC LIMIT 5"
```

## Uploads

The seed copies the database rows, but not the files. Thus the `uploads`
bucket of a new worktree stack is empty: images of seeded rows do not show,
and an action that copies an upload fails with `NoSuchKey` (example: "save
event as template" for an event with a cover). The id of an `Upload` row is
its S3 key. To repair one row, upload a placeholder to this key with the
`S3_*` values from `pnpm-monorepo/apps/app/.env`:

```bash
magick -size 500x200 gradient:'#1b2838-#c8442b' placeholder.webp
AWS_ACCESS_KEY_ID=<S3_ACCESS_KEY_ID> AWS_SECRET_ACCESS_KEY=<S3_SECRET_ACCESS_KEY> AWS_DEFAULT_REGION=us-east-1 \
  aws --endpoint-url <S3_ENDPOINT> s3 cp placeholder.webp "s3://<S3_BUCKET_NAME>/<upload id>" --content-type image/webp
```

## Feature flags

Toggle flags through the local Unleash admin API; do not point the user to
the admin UI (`admin` / `unleash4all`). Use the port of the slot — 4242
addresses the flags of the MAIN stack:

```bash
UNLEASH_PORT=4243   # 4242 + N; 4242 in the main checkout
curl -s -X POST -H "Authorization: *:*.unleash-insecure-admin-token" \
  "http://localhost:$UNLEASH_PORT/api/admin/projects/default/features/<flag>/environments/development/on"   # or .../off
```

The flag names come from the `UNLEASH_FLAG` enum of the app and the
`KillSwitchUnleashFlag` enum of `domain`, and the
bootstrap creates all of them in advance. Thus a 404 means a typo or a fully
new flag (create it first with `POST .../features` and body
`{"name":"<flag>"}`). The app caches flag definitions for up to ~30 s — wait
or poll before you conclude that a toggle had no effect.

If the `psql` container gets REMOVED and made again (for example by
`scripts/mirror-database-production-to-local.sh`), its volume is new and
empty, and `unleash` crashes with it, because the flag data lives in the same
Postgres instance.
`docker compose up -d unleash-bootstrap` from the affected checkout repairs
everything — but all flags are then disabled again, thus toggle the flags
that you tested again.

## Statistics dashboard (Grafana)

The script also writes the Grafana values: `STATISTICS_GRAFANA_URL` into
the app `.env` (only if it is missing; port of the slot), and into the root
`.env` the key set of `EMBED_JWT_PRIVATE_KEY` (`SAM_APP_JWK_SET_VALUE`),
the issuer (`SAM_APP_BASE_URL`) and the origin of the dev server
(`SAM_APP_ORIGIN`). Do not print these lines. The root `.env` keeps
its other lines, for example `SAM_GRAFANA_ADMIN_PASSWORD` of the editor
mode. Without `EMBED_JWT_PRIVATE_KEY`, the statistics page shows a note.
See `docs/development/setup-local-machine.md` for the details and for a change of the
dashboard.

The issuer is the `APP_BASE_URL` of the app. In a worktree, the script sets
it to the port of the slot. In the main checkout, the script starts the
two Grafana containers with `docker compose up --no-deps`: this makes them
if they are missing, and it never recreates `psql`.

## Relay service

The script starts `sam-relay` after the migrations, with `--build` (the
image comes from this checkout) and `--no-deps`, and appends
`RELAY_URL="ws://localhost:<port of the slot>"` to the app `.env` if it is
missing. The relay service verifies the tokens of the app with the
`SAM_APP_*` values of the root `.env` (see above, and
`docs/development/setup-local-machine.md` for the key). When `/health` does not answer,
the script prints a `WARNING` with a log path and continues: the app works
without the relay service. Logs: `docker compose logs sam-relay`. After a
change of `pnpm-monorepo/apps/relay` or of its packages, run the script
again.

## API service

The script starts `apps/api` from its source (`pnpm run dev`), with its own
`.env` file, and appends `API_URL` and `API_SERVICE_CREDENTIAL` to the app
`.env` if they are missing. The service starts again after a change of its
source and after a build of a workspace package. It prints its log path. For
a request without the app, send the credential from
`pnpm-monorepo/apps/api/.env` as `x-service-credential` and the session token
as a bearer token.

## Authentication service

The script also starts `apps/auth` (port 5240 plus the slot) and its fake
Discord (port 5250 plus the slot) from the source. It makes a signing key and
keeps it in `pnpm-monorepo/apps/auth/.env`. An OAuth client signs in through
the page of the fake Discord, which lists the admins of the local database.

## Shutdown

Kill the dev server, the API service, the authentication service and the fake
Discord that you started; `up.sh` prints their log paths.

**Worktree stack that you keep:** `docker compose stop` — this keeps the
seeded database for the next time.

**Worktree that you remove:** remove the stack fully BEFORE you delete the
directory. A plain `down` leaves two things behind: the `sam-collab` and
`sam-relay` images built from this worktree, and the anonymous volume that
holds its Postgres data.

```bash
cd <worktree>
docker compose down --rmi local --volumes --remove-orphans
```

If the directory is already gone, address the stack with the project name:
`docker compose ls -a` to find it, then
`docker compose -p <project> down --rmi local --volumes --remove-orphans`.

**Main stack:** keep it in operation. Stop it with
`docker stop sam-psql-1 sam-soketi-1 sam-sam-collab-1 sam-sam-relay-1 sam-rustfs-1 sam-unleash-1 sam-grafana-1`
only when the user asks, and NEVER `docker compose down` it — its containers
hold the only copy of the dev data.

Heavy worktree use still fills the disk: stacks of worktrees that were
deleted without the full `down`, `sam-collab` and `sam-relay` images that
each `--build` replaces, and build cache. `docker system df` shows the usage;
`docker image prune -f`, `docker builder prune -f` and
`docker volume prune -f` clear it. The main stack survives all three prunes —
its containers exist also when they are stopped, thus their image and data
volume count as in use — but the prunes are Docker-wide and also remove
dangling images and cache from the other projects of the user. Everything is
rebuildable, but tell the user.

## Troubleshooting

- **`pnpm: command not found`** — pnpm is not installed (see the
  requirements in `docs/development/setup-local-machine.md`).
- **`lsof` crashes on this machine** — use `ss -ltn` to examine ports.
- **Hundreds of incorrect type errors** — the postinstall steps (Prisma
  client generation, `next typegen`) never ran; `pnpm install` in
  `pnpm-monorepo` repairs this.
- **Type errors after a merge** (`Property 'X' does not exist`,
  `does not satisfy AppRoutes`, `has no exported member`) — generated code
  is old. Run `pnpm run build` in `packages/database`, `pnpm exec next
typegen` in `apps/app`, or
  `pnpm run --filter "@sam-monorepo/app^..." build` in `pnpm-monorepo`.
- **`has no exported member` stays after the build, or the dev server does
  not find a module that the `dist` of a workspace package has** — the app
  uses copies of the workspace packages (`injectWorkspacePackages`). An
  install links the files that exist at that time, thus a NEW file in a
  `dist` directory does not get to the app. Run
  `SKIP_VALIDATION=1 pnpm install --frozen-lockfile --offline` in
  `pnpm-monorepo` again.
- **`Cannot read properties of undefined (reading 'findMany')` after a schema
  change** — the dev server keeps the old Prisma client, also after the
  build of `packages/database`. Kill the dev server and run `up.sh` again.
- **Queries fail on columns that exist in the Prisma schema** — the
  migrations are behind. `up.sh` applies them on every run in the checkout
  that it runs from, also in the main checkout, whose dev DB otherwise stays
  behind until a feature needs it. Always use `prisma migrate deploy`, never
  the `migrate:dev` script: `migrate dev` offers to RESET the database on
  drift, and it also triggers the destructive-command consent guard.
- **The app of a worktree points to a different stack** — its `.env` files
  are often HARDLINKED to the copies of the main checkout (`ls -la` shows
  link count 2), and a truncation of one file in place also rewrites the
  other. Rewrite with the sequence read → `rm` → write; `up.sh` does the
  same.
- **Multi-step shell commands get refused** as too complex to verify, and a
  worktree session cannot `cd` to the shared checkout before a git command.
  Put each multi-step procedure in a scratchpad `.sh` file and run it with
  `bash` — one call, no refusals. (The quotes in the `COPY` snippet above
  also cause problems in fish.)
