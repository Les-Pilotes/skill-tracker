-- One line per table: name, row count, checksum of the whole content.
SET timezone = 'UTC'; SET datestyle = 'ISO'; SET intervalstyle = 'postgres'; SET extra_float_digits = 1; SET bytea_output = 'hex';
\pset format unaligned
\pset tuples_only on
\pset fieldsep ' '
SELECT format('SELECT %L, count(*), coalesce(md5(string_agg(md5(t::text), '''' ORDER BY md5(t::text) COLLATE "C")), ''empty'') FROM %I.%I t', schemaname || '.' || tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname IN ('public', 'auth') ORDER BY schemaname, tablename COLLATE "C"
\gexec
