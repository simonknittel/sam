-- Drops the hypertables of the target database of a mirror before the
-- restore. `pg_restore --clean` cannot drop them: it drops their primary keys
-- with `ALTER TABLE ONLY`, which TimescaleDB refuses for a hypertable. See
-- `docs/mirror-database.md` for more information.
SELECT format('DROP TABLE %I.%I;', hypertable_schema, hypertable_name)
FROM timescaledb_information.hypertables
\gexec
