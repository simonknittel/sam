# Mirror the database

## Copy the production database to your local machine

- fish: `bwu && bw sync && ./scripts/mirror-database-production-to-local.sh (bw get password "SAM (Prod) | PostgreSQL"); bw lock`
- bash: `bwu && bw sync && ./scripts/mirror-database-production-to-local.sh $(bw get password "SAM (Prod) | PostgreSQL"); bw lock`

> [!WARNING]
> Run the script from a checkout in a directory with the name `sam` (for example the main checkout, not a git worktree with a different name). The script uses the hardcoded container name `sam-psql-1`, and Docker Compose makes the container name from the directory name.

### Sensitive data

The production-to-local mirror removes sensitive data:

- The dump does not include the data of the `Session`, `VerificationToken`, `EmailConfirmationToken` and `WebPushSubscription` tables. The restore creates these tables empty.
- Directly after the restore, also after a failed restore, `scripts/anonymize-mirrored-database.sql` sets the OAuth tokens on `Account` to null and anonymizes the email addresses on `User` and in `AuditEvent` payloads. The statements that make the hypertables again (see below) run after the anonymization. Thus a failure of these statements leaves no data that is not anonymized.
- The script removes the dump in the container also after a failure.

The production-to-stage mirror copies the database without changes.

## Copy the production database to the stage database

- fish: `bwu && bw sync && ./scripts/mirror-database-production-to-stage.sh (bw get password "SAM (Prod) | PostgreSQL") (bw get password "SAM (develop) | PostgreSQL"); bw lock`
- bash: `bwu && bw sync && ./scripts/mirror-database-production-to-stage.sh $(bw get password "SAM (Prod) | PostgreSQL") $(bw get password "SAM (develop) | PostgreSQL"); bw lock`

## The extension TimescaleDB and the hypertables

The two scripts and the seed of a worktree stack in the `up.sh` script of the
[run-app skill](../../.agents/skills/run-app/SKILL.md) (a copy of the database of
the main checkout) use the same procedure:

1. [print-hypertable-statements.sql](../../scripts/print-hypertable-statements.sql)
   reads the hypertables of the source database. It prints the statements
   that make them again: the time dimension, the columnstore settings and the
   columnstore policies. When the source uses a different feature of
   TimescaleDB (for example a retention policy or a continuous aggregate),
   the file stops the mirror before the restore. Then add the feature to the
   file.
2. The dump does not include the extension `timescaledb`
   (`--exclude-extension=timescaledb`) and the chunks of the hypertables
   (`--exclude-schema=_timescaledb_internal`). Thus the dump contains the
   hypertables as tables without rows.
3. Only the stage script:
   [drop-database-objects.sql](../../scripts/drop-database-objects.sql) drops
   the objects of the stage database, in one transaction: the schemas other
   than `public`, and the tables (also the hypertables), views, sequences,
   types and functions of the schema `public`. Thus an object that only the
   stage database has (for example a table of an older migration) does not
   stop the restore. The schema `public` and the extensions stay (see
   below). When the user of the stage database cannot drop an object, the
   mirror stops before the restore, and the stage database does not change.
   Before the drop, the script stops when the source and the target are the
   same database: the same connection string, or the same database name,
   server address and port. The local script and the seed restore into an
   empty database.
4. The restore makes the tables.
5. Only the local script: the anonymization (see
   [Sensitive data](#sensitive-data)).
6. The printed statements make the hypertables again, in one transaction.

Results:

- The history tables of the mirror have no rows (for example the history of
  the states and the raw frames of the Remote Control Program). No UI shows
  the history.
- The user of the restore owns the columnstore policies.
- For each hypertable, the restore shows the warning
  `column "id" should be used for segmenting or ordering`. The migrations
  show the same warning.

The scripts do not use the restore procedure of TimescaleDB
(`timescaledb_pre_restore()`, a dump with the extension, and
`timescaledb_post_restore()`):

- The procedure needs a superuser. The restore into the stage database runs
  as the owner of that database, which is not a superuser. Only a superuser
  can change the setting `timescaledb.restoring` and write the catalog of
  TimescaleDB.
- The procedure needs the same version of TimescaleDB in the source and the
  target database.

The target database has the extension already. The local database gets it
from the image of the `psql` service in [compose.yml](../../compose.yml), and
the stage database from the setup of its server (see
[Test and Production](./setup-test-and-production.md#1-set-up-a-postgresql-database)).
The drop before the stage restore keeps the schema `public` with the
extensions. A new extension `timescaledb` would not have the changes of
[statistics-reader-role.sql](../../pnpm-monorepo/packages/database/prisma/statistics-reader-role.sql)
to the rights on its functions.

`--exclude-extension` needs `pg_dump` 17 or later. The scripts run `pg_dump`
in a container of the image of the `psql` service in
[compose.yml](../../compose.yml), which has `pg_dump` 18.
