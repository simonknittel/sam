#!/bin/sh

# Usage: `./scripts/mirror-database-production-to-stage.sh "postgresql://<user>:<pass>@<host>:5432/production" "postgresql://<user>:<pass>@<host>:5432/stage"`
# # See `docs/development/mirror-database.md` for more information

# Exit immediately if a command exits with a non-zero status.
set -e

# The container reads the connection strings from its environment. Thus they
# are not in the arguments of a process.
export SOURCE_CONNECTION_STRING="$1"
export TARGET_CONNECTION_STRING="$2"
SCRIPT_DIRECTORY=$(cd "$(dirname "$0")" && pwd)

# The mirror drops the objects of the target. Thus it stops when the source
# and the target are the same database: the same connection string, or the
# same database on the same server (see below).
if [ "$SOURCE_CONNECTION_STRING" = "$TARGET_CONNECTION_STRING" ]; then
	echo "The source and the target are the same database" >&2
	exit 1
fi

# Same image as the psql service in compose.yml — keep the two in sync.
# The container has no `~/.postgresql/root.crt`. Thus a connection with
# `sslmode=verify-full` uses the CA roots of the system (`sslrootcert=system`).
# libpq refuses `sslrootcert=system` with a weaker `sslmode`, thus the
# commands of the target use it only when the target connection string has
# `sslmode=verify-full`. The production connection string always has it.
# The dump leaves out the extension timescaledb and the chunks of the
# hypertables. drop-database-objects.sql drops the objects of the stage
# database before the restore. The schema public and the extensions stay.
# The statements of print-hypertable-statements.sql make the hypertables
# again. See docs/development/mirror-database.md.
docker container run -it --rm --env SOURCE_CONNECTION_STRING --env TARGET_CONNECTION_STRING \
	--volume "$SCRIPT_DIRECTORY:/scripts:ro" \
	"timescale/timescaledb:2.32.1-pg18@sha256:70e6526ad8e31e3f4833f2c5863b50b92d7a6bee4d432ad1f660e2c6dd956d94" bash -c '
	set -e
	SERVER_QUERY="SELECT current_database(), inet_server_addr(), inet_server_port()"
	SOURCE_SERVER=$(PGSSLROOTCERT=system psql --dbname="$SOURCE_CONNECTION_STRING" --no-psqlrc --tuples-only --no-align --set ON_ERROR_STOP=1 --command="$SERVER_QUERY")
	case "$TARGET_CONNECTION_STRING" in *sslmode=verify-full*) export PGSSLROOTCERT=system ;; esac
	TARGET_SERVER=$(psql --dbname="$TARGET_CONNECTION_STRING" --no-psqlrc --tuples-only --no-align --set ON_ERROR_STOP=1 --command="$SERVER_QUERY")
	if [ "$SOURCE_SERVER" = "$TARGET_SERVER" ]; then
		echo "The source and the target are the same database" >&2
		exit 1
	fi
	PGSSLROOTCERT=system psql --dbname="$SOURCE_CONNECTION_STRING" --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --file=/scripts/print-hypertable-statements.sql --output=hypertable-statements.sql
	PGSSLROOTCERT=system pg_dump --dbname="$SOURCE_CONNECTION_STRING" --no-owner --no-privileges --no-acl --no-tablespaces --exclude-extension=timescaledb --exclude-schema=_timescaledb_internal --format=custom --file dump
	psql --dbname="$TARGET_CONNECTION_STRING" --no-psqlrc --quiet --single-transaction --set ON_ERROR_STOP=1 --file=/scripts/drop-database-objects.sql
	pg_restore --dbname="$TARGET_CONNECTION_STRING" --no-owner dump
	psql --dbname="$TARGET_CONNECTION_STRING" --no-psqlrc --quiet --single-transaction --set ON_ERROR_STOP=1 --file=hypertable-statements.sql --output=/dev/null'

echo "✅ Successfully mirrored database (production to stage)"
