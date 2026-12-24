-- 003_lock_roles.sql
-- Closes privilege escalation: until now any signed-in user could insert a
-- profile with role = 'manager', or change their own role or person_id.
-- Profiles are created only by the service role (create-stagiaire) or by an
-- administrator in the SQL editor. The web app only ever reads its own profile.

BEGIN;

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;

-- Second lock: without the table privilege, a policy added by mistake later
-- cannot reopen the hole. SELECT stays, limited by profiles_select_own.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.profiles FROM PUBLIC, anon, authenticated;

-- SECURITY DEFINER functions must not resolve tables through the caller's path.
ALTER FUNCTION public.is_manager()   SET search_path = public, pg_temp;
ALTER FUNCTION public.my_person_id() SET search_path = public, pg_temp;

COMMIT;
