-- Every account, its role and whether it ever signed in. Contains personal data: keep outside the repo.
\echo '== Accounts with a profile'
SELECT p.role, u.email, pe.name AS linked_member, u.raw_app_meta_data ->> 'providers' AS sign_in, u.created_at::date AS created, u.last_sign_in_at::date AS last_seen
FROM public.profiles p JOIN auth.users u ON u.id = p.id LEFT JOIN public.people pe ON pe.id = p.person_id ORDER BY p.role, u.created_at;
\echo '== Accounts without a profile (no access, but someone signed in)'
SELECT u.email, u.raw_app_meta_data ->> 'providers' AS sign_in, u.created_at::date AS created, u.last_sign_in_at::date AS last_seen
FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id WHERE p.id IS NULL ORDER BY u.created_at;
\echo '== Accounts whose linked member has a different email'
SELECT u.email AS account, pe.name AS linked_member, pe.email AS member_email
FROM public.profiles p JOIN auth.users u ON u.id = p.id JOIN public.people pe ON pe.id = p.person_id WHERE lower(u.email) IS DISTINCT FROM lower(pe.email);
