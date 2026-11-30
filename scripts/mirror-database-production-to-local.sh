#!/bin/sh

# Usage: `./scripts/mirror-database-production-to-local.sh "postgresql://<user>:<pass>@<host>:5432/<database>"`
# # See `docs/mirror-database.md` for more information

# Exit immediately if a command exits with a non-zero status.
set -e

CONNECTION_STRING=$1
SCRIPT_DIRECTORY=$(dirname "$0")

docker compose rm --stop --force psql
docker compose up --detach --wait psql

# The excluded tables only contain live credentials (session tokens, email
# confirmation tokens, web push subscriptions) which must not leave
# production. Their tables get restored empty. The dump file gets removed
# because it still contains the not yet anonymized data of the other tables.
# The production connection string uses `sslmode=verify-full`. The container
# has no `~/.postgresql/root.crt`, thus the commands that connect to
# production use the system CA roots. Only these commands: with
# `sslrootcert=system`, libpq refuses a weaker `sslmode`, and the local
# `pg_restore` and `psql` connect without TLS.
# The dump leaves out the extension timescaledb and the chunks of the
# hypertables. The statements of print-hypertable-statements.sql make the
# hypertables again. See docs/mirror-database.md.
docker container cp "$SCRIPT_DIRECTORY/print-hypertable-statements.sql" sam-psql-1:/tmp/print-hypertable-statements.sql
docker container exec --interactive sam-psql-1 /bin/bash <<EOF
	cd /tmp && \
		PGSSLROOTCERT=system psql --dbname=$CONNECTION_STRING --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --file=print-hypertable-statements.sql --output=hypertable-statements.sql && \
		PGSSLROOTCERT=system pg_dump --dbname=$CONNECTION_STRING --no-owner --no-privileges --no-acl --no-tablespaces --exclude-extension=timescaledb --exclude-schema=_timescaledb_internal --exclude-table-data='"Session"' --exclude-table-data='"VerificationToken"' --exclude-table-data='"EmailConfirmationToken"' --exclude-table-data='"WebPushSubscription"' --format=custom --file dump && \
		pg_restore --dbname=postgresql://postgres:admin@localhost:5432/db --no-owner --clean --if-exists dump && \
		psql --dbname=postgresql://postgres:admin@localhost:5432/db --no-psqlrc --quiet --single-transaction --set ON_ERROR_STOP=1 --file=hypertable-statements.sql --output=/dev/null && \
		rm dump print-hypertable-statements.sql hypertable-statements.sql
EOF

docker container exec --interactive sam-psql-1 psql --dbname=postgresql://postgres:admin@localhost:5432/db --set ON_ERROR_STOP=1 --quiet < "$SCRIPT_DIRECTORY/anonymize-mirrored-database.sql"

echo "✅ Successfully mirrored database (production to local)"
