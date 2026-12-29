# Mirror the database

## Copy the production database to your local machine

- fish: `bwu && bw sync && ./scripts/mirror-database-production-to-local.sh (bw get password "SAM (Prod) | PostgreSQL"); bw lock`
- bash: `bwu && bw sync && ./scripts/mirror-database-production-to-local.sh $(bw get password "SAM (Prod) | PostgreSQL"); bw lock`

> [!WARNING]
> Run the script from a checkout in a directory with the name `sam` (for example the main checkout, not a git worktree with a different name). The script uses the hardcoded container name `sam-psql-1`, and Docker Compose makes the container name from the directory name.

### Sensitive data

The mirror removes sensitive data:

- The dump does not include the data of the `Session`, `VerificationToken`, `EmailConfirmationToken` and `WebPushSubscription` tables. The restore creates these tables empty.
- Directly after the restore, also after a failed restore, `scripts/anonymize-mirrored-database.sql` sets the OAuth tokens on `Account` to null and anonymizes the email addresses on `User` and in `AuditEvent` payloads.
- The script removes the dump in the container, also after a failure.

## Hypertables

The script and the seed of a worktree stack ([run-app skill](../../.agents/skills/run-app/SKILL.md)) do not copy the rows of the hypertables. Thus the history tables of the mirror are empty, for example the history of the states of the Remote Control Program.

The dump leaves out the extension `timescaledb` and the chunks of the hypertables. After the restore, the statements of [print-hypertable-statements.sql](../../scripts/print-hypertable-statements.sql) make the hypertables again. When the source uses a feature of TimescaleDB that this file does not know, the file stops the mirror before the restore. Then add the feature to the file.

The restore shows the warning `column "id" should be used for segmenting or ordering` for each hypertable. Ignore it.

The mirror does not use the restore procedure of TimescaleDB (`timescaledb_pre_restore()`), because that procedure needs the same version of TimescaleDB in the source and the target database.
