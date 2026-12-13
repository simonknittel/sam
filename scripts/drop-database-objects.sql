-- Drops the objects of the target database of a mirror before the restore,
-- also the hypertables. The schema public and the extensions stay. See
-- `docs/development/mirror-database.md` for more information.

-- The regclass, regtype and regprocedure values of the output then include
-- the schema.
SET search_path TO pg_catalog;
-- Hides the notices about the objects that a CASCADE drops, and about the
-- objects that an earlier CASCADE dropped already (IF EXISTS).
SET client_min_messages TO warning;

-- The schemas, except the schema public, the schemas of the system and the
-- schemas of the extensions.
SELECT format('DROP SCHEMA IF EXISTS %I CASCADE;', nspname)
FROM pg_namespace
WHERE nspname NOT IN ('public', 'information_schema')
	AND nspname NOT LIKE 'pg\_%'
	AND NOT EXISTS (
		SELECT FROM pg_depend
		WHERE classid = 'pg_namespace'::regclass
			AND objid = pg_namespace.oid
			AND deptype = 'e'
	)
\gexec

-- The objects of the schema public. An object of an extension stays (deptype
-- 'e'). An object that is a part of a different object (deptype 'i', for
-- example the sequence of an identity column) goes with that object.
SELECT format(
	'DROP %s IF EXISTS %s CASCADE;',
	CASE relkind
		WHEN 'r' THEN 'TABLE'
		WHEN 'p' THEN 'TABLE'
		WHEN 'f' THEN 'FOREIGN TABLE'
		WHEN 'v' THEN 'VIEW'
		WHEN 'm' THEN 'MATERIALIZED VIEW'
		WHEN 'S' THEN 'SEQUENCE'
		WHEN 'c' THEN 'TYPE'
	END,
	oid::regclass
)
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
	AND relkind IN ('r', 'p', 'f', 'v', 'm', 'S', 'c')
	AND NOT EXISTS (
		SELECT FROM pg_depend
		WHERE classid = 'pg_class'::regclass
			AND objid = pg_class.oid
			AND deptype IN ('e', 'i')
	)
\gexec

SELECT format(
	'DROP %s IF EXISTS %s CASCADE;',
	CASE typtype WHEN 'd' THEN 'DOMAIN' ELSE 'TYPE' END,
	oid::regtype
)
FROM pg_type
WHERE typnamespace = 'public'::regnamespace
	AND typtype IN ('d', 'e', 'r')
	AND NOT EXISTS (
		SELECT FROM pg_depend
		WHERE classid = 'pg_type'::regclass
			AND objid = pg_type.oid
			AND deptype IN ('e', 'i')
	)
\gexec

SELECT format('DROP ROUTINE IF EXISTS %s CASCADE;', oid::regprocedure)
FROM pg_proc
WHERE pronamespace = 'public'::regnamespace
	AND NOT EXISTS (
		SELECT FROM pg_depend
		WHERE classid = 'pg_proc'::regclass
			AND objid = pg_proc.oid
			AND deptype IN ('e', 'i')
	)
\gexec
