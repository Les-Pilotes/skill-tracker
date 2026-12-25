-- Access rules test. Runs on a local database or on the live one: everything
-- happens in one transaction that is always rolled back, with invented users.
\set ON_ERROR_STOP on
\set QUIET on
BEGIN;
CREATE TEMP TABLE result (n SERIAL, check_name TEXT, ok BOOLEAN) ON COMMIT DROP;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-a000-000000000001', 'test-manager@example.invalid'),
  ('00000000-0000-4000-a000-000000000002', 'test-user-a@example.invalid'),
  ('00000000-0000-4000-a000-000000000003', 'test-user-b@example.invalid'),
  ('00000000-0000-4000-a000-000000000004', 'test-stranger@example.invalid');
INSERT INTO public.people (id, name, role) VALUES
  ('00000000-0000-4000-b000-000000000002', 'Test A', 'Stagiaire'),
  ('00000000-0000-4000-b000-000000000003', 'Test B', 'Stagiaire');
INSERT INTO public.profiles (id, role, person_id) VALUES
  ('00000000-0000-4000-a000-000000000001', 'manager', NULL),
  ('00000000-0000-4000-a000-000000000002', 'stagiaire', '00000000-0000-4000-b000-000000000002'),
  ('00000000-0000-4000-a000-000000000003', 'stagiaire', '00000000-0000-4000-b000-000000000003');
INSERT INTO public.skills (id, person_id, name) VALUES
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-b000-000000000002', 'Test'),
  ('00000000-0000-4000-c000-000000000003', '00000000-0000-4000-b000-000000000003', 'Test');
INSERT INTO public.evaluations (id, person_id) VALUES
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-b000-000000000002'),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-b000-000000000003');
INSERT INTO public.evaluation_scores (evaluation_id, skill_id, score) VALUES
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000002', 3),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000003', 4);
-- Missions: A has one closed and one open, B has one open.
INSERT INTO public.skill_library (id, name, cv_name) VALUES ('00000000-0000-4000-e000-000000000001', 'Test skill', 'Test');
INSERT INTO public.missions (id, person_id, skill_id, title, success, help, review_on, outcome, answer, answered_at, verdict, note, closed_at) VALUES
  ('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-e000-000000000001', 'Closed A', 'x', 0, '2026-01-01', 'ok', 'x', now(), 'ok', 'x', now()),
  ('00000000-0000-4000-f000-000000000002', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-e000-000000000001', 'Open A', 'x', 0, '2026-01-01', NULL, NULL, NULL, NULL, NULL, NULL),
  ('00000000-0000-4000-f000-000000000003', '00000000-0000-4000-b000-000000000003', '00000000-0000-4000-e000-000000000001', 'Open B', 'x', 0, '2026-01-01', NULL, NULL, NULL, NULL, NULL, NULL);

DO $test$
DECLARE
  c RECORD;
  got BIGINT;
  mgr  TEXT := '00000000-0000-4000-a000-000000000001';
  usr  TEXT := '00000000-0000-4000-a000-000000000002';
  strg TEXT := '00000000-0000-4000-a000-000000000004';
BEGIN
  FOR c IN SELECT * FROM (VALUES
    -- who, database role, user id, statement, rows expected (0 = blocked, -1 = refused by a data rule)
    ('stranger: cannot make themself manager', 'authenticated', strg, $q$INSERT INTO public.profiles (id, role) VALUES (auth.uid(), 'manager')$q$, 0),
    ('stranger: cannot attach themself to a member', 'authenticated', strg, $q$INSERT INTO public.profiles (id, role, person_id) VALUES (auth.uid(), 'stagiaire', '00000000-0000-4000-b000-000000000002')$q$, 0),
    ('stranger: sees no test member', 'authenticated', strg, $q$SELECT 1 FROM public.people WHERE name IN ('Test A','Test B')$q$, 0),
    ('user: cannot change own role', 'authenticated', usr, $q$UPDATE public.profiles SET role = 'manager' WHERE id = auth.uid()$q$, 0),
    ('user: cannot switch to another member', 'authenticated', usr, $q$UPDATE public.profiles SET person_id = '00000000-0000-4000-b000-000000000003' WHERE id = auth.uid()$q$, 0),
    ('user: cannot delete own profile', 'authenticated', usr, $q$DELETE FROM public.profiles WHERE id = auth.uid()$q$, 0),
    ('user: sees only own profile', 'authenticated', usr, $q$SELECT 1 FROM public.profiles$q$, 1),
    ('user: sees only own member record', 'authenticated', usr, $q$SELECT 1 FROM public.people$q$, 1),
    ('user: sees only own evaluations', 'authenticated', usr, $q$SELECT 1 FROM public.evaluations$q$, 1),
    ('user: sees only own scores', 'authenticated', usr, $q$SELECT 1 FROM public.evaluation_scores$q$, 1),
    ('user: cannot add an evaluation', 'authenticated', usr, $q$INSERT INTO public.evaluations (person_id) VALUES ('00000000-0000-4000-b000-000000000002')$q$, 0),
    ('user: cannot change a score', 'authenticated', usr, $q$UPDATE public.evaluation_scores SET score = 5$q$, 0),
    ('visitor without login: sees nothing', 'anon', NULL, $q$SELECT 1 FROM public.people$q$, 0),
    ('visitor without login: cannot add a profile', 'anon', NULL, $q$INSERT INTO public.profiles (id, role) VALUES ('00000000-0000-4000-a000-000000000004', 'manager')$q$, 0),
    ('manager: reads own profile', 'authenticated', mgr, $q$SELECT 1 FROM public.profiles$q$, 1),
    ('manager: sees every member', 'authenticated', mgr, $q$SELECT 1 FROM public.people WHERE name IN ('Test A','Test B')$q$, 2),
    ('manager: adds a member', 'authenticated', mgr, $q$INSERT INTO public.people (name, role) VALUES ('Test C', 'Stagiaire')$q$, 1),
    ('manager: edits a member', 'authenticated', mgr, $q$UPDATE public.people SET role = 'Alternant' WHERE name = 'Test A'$q$, 1),
    ('manager: adds a skill', 'authenticated', mgr, $q$INSERT INTO public.skills (person_id, name) VALUES ('00000000-0000-4000-b000-000000000002', 'Test 2')$q$, 1),
    ('manager: adds an evaluation', 'authenticated', mgr, $q$INSERT INTO public.evaluations (person_id, created_by) VALUES ('00000000-0000-4000-b000-000000000002', auth.uid())$q$, 1),
    ('manager: adds a score', 'authenticated', mgr, $q$INSERT INTO public.evaluation_scores (evaluation_id, skill_id, score) VALUES ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000002', 5)$q$, 1),
    ('manager: edits a score', 'authenticated', mgr, $q$UPDATE public.evaluation_scores SET score = 5 WHERE evaluation_id = '00000000-0000-4000-d000-000000000002'$q$, 1),
    ('manager: deletes an evaluation', 'authenticated', mgr, $q$DELETE FROM public.evaluations WHERE id = '00000000-0000-4000-d000-000000000003'$q$, 1),
    ('stranger: sees no mission', 'authenticated', strg, $q$SELECT 1 FROM public.missions WHERE title IN ('Closed A','Open A','Open B')$q$, 0),
    ('stranger: sees no mission idea', 'authenticated', strg, $q$SELECT 1 FROM public.mission_ideas$q$, 0),
    ('stranger: cannot answer a mission', 'authenticated', strg, $q$SELECT public.answer_mission('00000000-0000-4000-f000-000000000002', 'ok', 'x')$q$, 0),
    ('user: sees only own missions', 'authenticated', usr, $q$SELECT 1 FROM public.missions WHERE title IN ('Closed A','Open A','Open B')$q$, 2),
    ('user: answers own open mission', 'authenticated', usr, $q$SELECT public.answer_mission('00000000-0000-4000-f000-000000000002', 'ok', 'It went well', 'Line')$q$, 1),
    ('user: says they are stuck', 'authenticated', usr, $q$SELECT public.answer_mission('00000000-0000-4000-f000-000000000002', 'stuck')$q$, 1),
    ('user: cannot answer someone else''s mission', 'authenticated', usr, $q$SELECT public.answer_mission('00000000-0000-4000-f000-000000000003', 'ok', 'x')$q$, 0),
    ('user: cannot change an answer once closed', 'authenticated', usr, $q$SELECT public.answer_mission('00000000-0000-4000-f000-000000000001', 'ko', 'x')$q$, 0),
    ('user: changes own CV line once closed', 'authenticated', usr, $q$SELECT public.set_cv_line('00000000-0000-4000-f000-000000000001', 'New line')$q$, 1),
    ('user: cannot change someone else''s CV line', 'authenticated', usr, $q$SELECT public.set_cv_line('00000000-0000-4000-f000-000000000003', 'x')$q$, 0),
    ('user: cannot change a mission directly', 'authenticated', usr, $q$UPDATE public.missions SET title = 'x'$q$, 0),
    ('user: cannot decide on own mission', 'authenticated', usr, $q$UPDATE public.missions SET verdict = 'ok', closed_at = now()$q$, 0),
    ('user: cannot give themself a mission', 'authenticated', usr, $q$INSERT INTO public.missions (person_id, skill_id, title, success, help, review_on) VALUES ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-e000-000000000001', 'x', 'x', 0, now())$q$, 0),
    ('user: cannot delete a mission', 'authenticated', usr, $q$DELETE FROM public.missions$q$, 0),
    ('user: cannot change a mission idea', 'authenticated', usr, $q$UPDATE public.mission_ideas SET title = 'x'$q$, 0),
    ('visitor without login: cannot read missions', 'anon', NULL, $q$SELECT 1 FROM public.missions$q$, 0),
    ('visitor without login: cannot answer', 'anon', NULL, $q$SELECT public.answer_mission('00000000-0000-4000-f000-000000000002', 'ok', 'x')$q$, 0),
    ('manager: sees every mission', 'authenticated', mgr, $q$SELECT 1 FROM public.missions WHERE title IN ('Closed A','Open A','Open B')$q$, 3),
    ('manager: closes an answered mission', 'authenticated', mgr, $q$UPDATE public.missions SET outcome = 'ok', answer = 'x', answered_at = now(), verdict = 'ok', note = 'x', closed_at = now() WHERE id = '00000000-0000-4000-f000-000000000002'$q$, 1),
    ('manager: cannot decide before the person answers', 'authenticated', mgr, $q$UPDATE public.missions SET verdict = 'ok', closed_at = now() WHERE id = '00000000-0000-4000-f000-000000000002'$q$, -1),
    ('manager: cannot open a second mission', 'authenticated', mgr, $q$INSERT INTO public.missions (person_id, skill_id, title, success, help, review_on) VALUES ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-e000-000000000001', 'x', 'x', 0, now())$q$, -1),
    ('manager: deletes a mission', 'authenticated', mgr, $q$DELETE FROM public.missions WHERE id = '00000000-0000-4000-f000-000000000002'$q$, 1),
    ('server function: can still create a profile', 'service_role', NULL, $q$INSERT INTO public.profiles (id, role, person_id) VALUES ('00000000-0000-4000-a000-000000000004', 'stagiaire', '00000000-0000-4000-b000-000000000003')$q$, 1)
  ) AS t(name, db_role, uid, stmt, want)
  LOOP
    got := 0;
    PERFORM set_config('request.jwt.claims',
      CASE WHEN c.uid IS NULL THEN '' ELSE json_build_object('sub', c.uid, 'role', c.db_role)::text END, true);
    BEGIN
      EXECUTE format('SET LOCAL ROLE %I', c.db_role);
      EXECUTE c.stmt;
      GET DIAGNOSTICS got = ROW_COUNT;
      RAISE EXCEPTION USING ERRCODE = 'ZZ001';          -- undo this check
    EXCEPTION
      WHEN SQLSTATE 'ZZ001' THEN NULL;
      WHEN insufficient_privilege THEN got := 0;         -- blocked
      WHEN check_violation OR unique_violation THEN got := -1;
    END;
    INSERT INTO result (check_name, ok) VALUES (c.name, got = c.want);
  END LOOP;
END $test$;

\pset footer off
SELECT CASE WHEN ok THEN 'ok' ELSE 'FAIL' END AS result, check_name FROM result ORDER BY n;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM result WHERE NOT ok) THEN RAISE EXCEPTION 'access rules are NOT safe'; END IF;
END $$;
ROLLBACK;
\echo 'All access checks passed. Nothing was saved.'
