#!/bin/sh

# Usage: `./scripts/mirror-database-production-to-local.sh "postgresql://<user>:<pass>@<host>:5432/<database>"`
# # See `docs/development/mirror-database.md` for more information

# Exit immediately if a command exits with a non-zero status.
set -e

# The container reads the connection string from its environment. Thus it is
# not in the arguments of a process, and the shell of the container does not
# interpret it.
export CONNECTION_STRING="$1"
SCRIPT_DIRECTORY=$(dirname "$0")

docker compose rm --stop --force psql
docker compose up --detach --wait psql

# The excluded tables only contain live credentials (session tokens, email
# confirmation tokens, web push subscriptions) which must not leave
# production. Their tables get restored empty. The dump file gets removed
# also after a failure, because it contains the not yet anonymized data of
# the other tables.
# The anonymization runs directly after the restore, also after a failed
# restore: pg_restore continues after an error, thus the database can
# contain data. A failure of a later step thus leaves no data that is not
# anonymized.
# The production connection string uses `sslmode=verify-full`. The container
# has no `~/.postgresql/root.crt`, thus the commands that connect to
# production use the system CA roots. Only these commands: with
# `sslrootcert=system`, libpq refuses a weaker `sslmode`, and the local
# `pg_restore` and `psql` connect without TLS.
# The dump leaves out the extension timescaledb and the chunks of the
# hypertables. The statements of print-hypertable-statements.sql make the
# hypertables again. See docs/development/mirror-database.md.
docker container cp "$SCRIPT_DIRECTORY/print-hypertable-statements.sql" sam-psql-1:/tmp/print-hypertable-statements.sql
docker container cp "$SCRIPT_DIRECTORY/anonymize-mirrored-database.sql" sam-psql-1:/tmp/anonymize-mirrored-database.sql
docker container exec --interactive --env CONNECTION_STRING sam-psql-1 /bin/bash <<'EOF'
	set -e
	cd /tmp
	trap 'rm -f dump print-hypertable-statements.sql anonymize-mirrored-database.sql hypertable-statements.sql' EXIT
	LOCAL_CONNECTION_STRING=postgresql://postgres:admin@localhost:5432/db
	PGSSLROOTCERT=system psql --dbname="$CONNECTION_STRING" --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --file=print-hypertable-statements.sql --output=hypertable-statements.sql
	PGSSLROOTCERT=system pg_dump --dbname="$CONNECTION_STRING" --no-owner --no-privileges --no-acl --no-tablespaces --exclude-extension=timescaledb --exclude-schema=_timescaledb_internal --exclude-table-data='"Session"' --exclude-table-data='"VerificationToken"' --exclude-table-data='"EmailConfirmationToken"' --exclude-table-data='"WebPushSubscription"' --format=custom --file dump
	RESTORE_STATUS=0
	pg_restore --dbname="$LOCAL_CONNECTION_STRING" --no-owner --clean --if-exists dump || RESTORE_STATUS=$?
	rm dump
	psql --dbname="$LOCAL_CONNECTION_STRING" --no-psqlrc --quiet --set ON_ERROR_STOP=1 --file=anonymize-mirrored-database.sql
	if [ "$RESTORE_STATUS" -ne 0 ]; then
		echo "pg_restore failed with the status $RESTORE_STATUS. The anonymization ran." >&2
		exit "$RESTORE_STATUS"
	fi
	psql --dbname="$LOCAL_CONNECTION_STRING" --no-psqlrc --quiet --single-transaction --set ON_ERROR_STOP=1 --file=hypertable-statements.sql --output=/dev/null
EOF

echo "✅ Successfully mirrored database (production to local)"
