-- Prints the access rules only (no rows), to compare the live database with the repo.
\pset format unaligned
\pset tuples_only on
\pset fieldsep ' | '
SELECT 'rls', c.relname, c.relrowsecurity, c.relforcerowsecurity FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r','p') ORDER BY 2;
SELECT 'view', c.relname, c.relkind, coalesce(array_to_string(c.reloptions, ','), '') FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('v','m') ORDER BY 2;
SELECT 'policy', tablename, policyname, permissive, cmd, roles, regexp_replace(coalesce(qual,'-'), '\s+', ' ', 'g'), regexp_replace(coalesce(with_check,'-'), '\s+', ' ', 'g') FROM pg_policies WHERE schemaname = 'public' ORDER BY 2, 3;
SELECT 'function', p.oid::regprocedure, p.prosecdef, coalesce(array_to_string(p.proconfig, ','), '-'), md5(regexp_replace(p.prosrc, '\s+', ' ', 'g')) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e') ORDER BY 2::text;
SELECT 'grant', table_name, grantee, string_agg(privilege_type, ',' ORDER BY privilege_type) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND grantee IN ('anon','authenticated','PUBLIC') GROUP BY 2, 3 ORDER BY 2, 3;
SELECT 'column', table_name, column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 2, 3;
SELECT 'constraint', conrelid::regclass, conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype <> 'n' ORDER BY 2::text, 3;
SELECT 'trigger', tgrelid::regclass, tgname, tgfoid::regproc FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace IN ('public'::regnamespace, 'auth'::regnamespace)) ORDER BY 2::text, 3;
