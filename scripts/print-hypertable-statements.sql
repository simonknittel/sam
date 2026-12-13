-- Prints the statements that make the hypertables of this database again,
-- with their columnstore settings and columnstore policies. A mirror runs it
-- on the source database before the dump, and runs the output on the target
-- database after the restore. See `docs/development/mirror-database.md` for more
-- information.

-- A database without the extension has no hypertables, for example the
-- database of the main checkout before the migration add_timescaledb_extension
-- (the seed of a worktree stack).
SELECT EXISTS (SELECT FROM pg_extension WHERE extname = 'timescaledb') AS has_timescaledb \gset
\if :has_timescaledb

-- The regclass values of the output then include the schema.
SET search_path TO pg_catalog;

-- The statements make only a time dimension, the columnstore settings and the
-- columnstore policies. For a different feature of TimescaleDB, the mirror
-- stops before it changes the target database.
DO $$
BEGIN
	IF EXISTS (
		SELECT FROM timescaledb_information.dimensions
		WHERE dimension_type <> 'Time' OR time_interval IS NULL OR dimension_number > 1
	) OR EXISTS (
		SELECT FROM timescaledb_information.hypertable_columnstore_settings
		WHERE compress_interval_length IS NOT NULL
			OR EXISTS (
				SELECT FROM jsonb_array_elements(index) AS sparse_index
				WHERE sparse_index ->> 'source' = 'config'
			)
	) OR EXISTS (
		SELECT FROM timescaledb_information.jobs
		WHERE proc_schema <> '_timescaledb_functions'
			OR (
				hypertable_name IS NOT NULL
				AND (
					proc_name <> 'policy_compression'
					OR config - 'hypertable_id' - 'compress_after' <> '{}'::jsonb
				)
			)
	) OR EXISTS (
		SELECT FROM timescaledb_information.continuous_aggregates
	) THEN
		RAISE EXCEPTION 'The database uses a feature of TimescaleDB that scripts/print-hypertable-statements.sql does not make again';
	END IF;
END
$$;

SELECT format(
	'SELECT create_hypertable(%L, by_range(%L, INTERVAL %L), create_default_indexes => false);',
	format('%I.%I', hypertable_schema, hypertable_name),
	column_name,
	time_interval
)
FROM timescaledb_information.dimensions
ORDER BY hypertable_schema, hypertable_name;

-- The view gives the segmentby columns without the quotes of identifiers.
SELECT format(
	'ALTER TABLE %s SET (%s);',
	settings.hypertable,
	concat_ws(
		', ',
		'timescaledb.enable_columnstore',
		'timescaledb.segmentby = ' || quote_literal((
			SELECT string_agg(quote_ident(column_name), ', ')
			FROM unnest(string_to_array(settings.segmentby, ',')) AS column_name
		)),
		'timescaledb.orderby = ' || quote_literal(settings.orderby)
	)
)
FROM timescaledb_information.hypertable_columnstore_settings AS settings
JOIN timescaledb_information.hypertables AS hypertable
	ON settings.hypertable = format('%I.%I', hypertable.hypertable_schema, hypertable.hypertable_name)::regclass
WHERE hypertable.compression_enabled
ORDER BY hypertable.hypertable_schema, hypertable.hypertable_name;

SELECT format(
	'CALL add_columnstore_policy(%L, after => INTERVAL %L, schedule_interval => INTERVAL %L);',
	format('%I.%I', hypertable_schema, hypertable_name),
	config ->> 'compress_after',
	schedule_interval
)
FROM timescaledb_information.jobs
WHERE proc_name = 'policy_compression'
ORDER BY hypertable_schema, hypertable_name;

\endif
