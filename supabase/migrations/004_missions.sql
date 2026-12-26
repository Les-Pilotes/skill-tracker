-- 004_missions.sql
-- The loop: one mission at a time per person. Adds three tables, changes none.
-- A person never writes to a table: two functions check who is asking and change only their own answer.

BEGIN;

CREATE TABLE public.skill_library (
  id        UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name      TEXT NOT NULL UNIQUE CHECK (length(btrim(name)) BETWEEN 1 AND 80),   -- a verb: "Parler à des inconnus"
  cv_name   TEXT NOT NULL CHECK (length(btrim(cv_name)) BETWEEN 1 AND 80),       -- as written on a CV
  position  SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE public.mission_ideas (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  skill_id   UUID NOT NULL REFERENCES public.skill_library(id) ON DELETE CASCADE,
  rung       SMALLINT NOT NULL CHECK (rung BETWEEN 1 AND 3),                     -- 1 is the easiest
  title      TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  success    TEXT NOT NULL CHECK (length(btrim(success)) BETWEEN 1 AND 200),     -- "C'est bon si..."
  cv_example TEXT NOT NULL DEFAULT '' CHECK (length(cv_example) <= 160),         -- only shown as an example
  UNIQUE (skill_id, rung, title)
);

CREATE TABLE public.missions (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  person_id   UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  skill_id    UUID NOT NULL REFERENCES public.skill_library(id) ON DELETE RESTRICT,
  idea_id     UUID REFERENCES public.mission_ideas(id) ON DELETE SET NULL,       -- NULL: written by the manager
  title       TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  success     TEXT NOT NULL CHECK (length(btrim(success)) BETWEEN 1 AND 200),
  help        SMALLINT NOT NULL CHECK (help BETWEEN 0 AND 2),                    -- 0 someone next to them, 1 someone to call, 2 alone
  review_on   DATE NOT NULL,
  created_by  UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- the person
  stuck_at    TIMESTAMPTZ,
  outcome     TEXT CHECK (outcome IN ('ok', 'ko')),
  answer      TEXT CHECK (length(answer) <= 1000),
  answered_at TIMESTAMPTZ,
  cv_line     TEXT CHECK (length(cv_line) <= 160),
  -- the manager
  verdict     TEXT CHECK (verdict IN ('ok', 'almost', 'stuck')),
  note        TEXT CHECK (length(note) <= 1000),
  closed_at   TIMESTAMPTZ,
  -- the person answers before the manager decides, and nothing is decided halfway
  CONSTRAINT answered_whole CHECK ((outcome IS NULL) = (answered_at IS NULL)),
  CONSTRAINT closed_whole   CHECK ((verdict IS NULL) = (closed_at IS NULL) AND (closed_at IS NOT NULL OR note IS NULL)),
  CONSTRAINT person_first   CHECK (closed_at IS NULL OR answered_at IS NOT NULL)
);
CREATE UNIQUE INDEX one_open_mission ON public.missions (person_id) WHERE closed_at IS NULL;
CREATE INDEX missions_person ON public.missions (person_id, created_at);

ALTER TABLE public.skill_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions      ENABLE ROW LEVEL SECURITY;

CREATE POLICY "library_manager_all"  ON public.skill_library FOR ALL    TO authenticated USING (public.is_manager()) WITH CHECK (public.is_manager());
CREATE POLICY "library_member_read"  ON public.skill_library FOR SELECT TO authenticated USING (public.my_person_id() IS NOT NULL);
CREATE POLICY "ideas_manager_all"    ON public.mission_ideas FOR ALL    TO authenticated USING (public.is_manager()) WITH CHECK (public.is_manager());
CREATE POLICY "ideas_member_read"    ON public.mission_ideas FOR SELECT TO authenticated USING (public.my_person_id() IS NOT NULL);
CREATE POLICY "missions_manager_all" ON public.missions      FOR ALL    TO authenticated USING (public.is_manager()) WITH CHECK (public.is_manager());
CREATE POLICY "missions_own_read"    ON public.missions      FOR SELECT TO authenticated USING (person_id = public.my_person_id());

REVOKE ALL ON public.skill_library, public.mission_ideas, public.missions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.skill_library, public.mission_ideas, public.missions TO authenticated;

-- "stuck", "going" (not stuck any more), "ok" or "ko". Only on their own mission, only while it is open.
CREATE FUNCTION public.answer_mission(p_mission UUID, p_outcome TEXT, p_answer TEXT DEFAULT NULL, p_cv_line TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_outcome IS NULL OR p_outcome NOT IN ('stuck', 'going', 'ok', 'ko') THEN
    RAISE EXCEPTION 'Réponse inconnue.' USING ERRCODE = '22023';
  END IF;
  IF p_outcome IN ('ok', 'ko') AND coalesce(btrim(p_answer), '') = '' THEN
    RAISE EXCEPTION 'Raconte en une phrase.' USING ERRCODE = '22023';
  END IF;
  IF p_outcome IN ('stuck', 'going') THEN
    UPDATE missions SET stuck_at = CASE WHEN p_outcome = 'stuck' THEN now() END
    WHERE id = p_mission AND person_id = my_person_id() AND closed_at IS NULL;
  ELSE
    UPDATE missions SET outcome = p_outcome, answer = btrim(p_answer), answered_at = now(), cv_line = nullif(btrim(p_cv_line), '')
    WHERE id = p_mission AND person_id = my_person_id() AND closed_at IS NULL;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cette mission est terminée ou n''est pas la tienne.' USING ERRCODE = '42501'; END IF;
END $$;

-- The CV line stays theirs, even once the mission is closed.
CREATE FUNCTION public.set_cv_line(p_mission UUID, p_cv_line TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE missions SET cv_line = nullif(btrim(p_cv_line), '') WHERE id = p_mission AND person_id = my_person_id();
  IF NOT FOUND THEN RAISE EXCEPTION 'Cette mission n''est pas la tienne.' USING ERRCODE = '42501'; END IF;
END $$;

REVOKE ALL ON FUNCTION public.answer_mission(UUID, TEXT, TEXT, TEXT), public.set_cv_line(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.answer_mission(UUID, TEXT, TEXT, TEXT), public.set_cv_line(UUID, TEXT) TO authenticated;

-- To start: 3 skills, 9 ideas. Managers can write their own missions too.
INSERT INTO public.skill_library (name, cv_name, position) VALUES
  ('Parler à des inconnus', 'Communiquer à l''oral', 1),
  ('Gérer les imprévus',    'Gérer les imprévus', 2),
  ('Mener un groupe',       'Coopérer et favoriser la collaboration', 3);
INSERT INTO public.mission_ideas (skill_id, rung, title, success, cv_example)
SELECT s.id, i.rung, i.title, i.success, i.cv_example FROM (VALUES
  ('Parler à des inconnus', 1, 'Appeler 10 jeunes avec un script', 'les dix appels sont faits. Même avec zéro inscrit.', '10 jeunes appelés pour une journée en entreprise'),
  ('Parler à des inconnus', 2, 'Appeler 20 jeunes sans script', 'cinq jeunes s''inscrivent.', '20 jeunes appelés, 6 inscrits'),
  ('Parler à des inconnus', 3, 'Accueillir 40 personnes à un événement', 'personne ne reste dans son coin.', 'Accueil de 40 personnes sur un événement'),
  ('Gérer les imprévus', 1, 'Préparer le plan B d''un atelier', 'tu as une solution pour chaque galère possible.', 'Plan B préparé pour un atelier'),
  ('Gérer les imprévus', 2, 'Tenir un atelier de 15 jeunes', 'l''atelier va jusqu''au bout.', 'Atelier de 15 jeunes animé, malgré un intervenant en retard'),
  ('Gérer les imprévus', 3, 'Gérer une journée avec 60 jeunes', 'tu décides sans attendre qu''on te dise quoi faire.', 'Journée de 60 jeunes gérée, avec un changement de salle à la dernière minute'),
  ('Mener un groupe', 1, 'Animer la réunion d''équipe', 'au bout de quinze minutes, chacun sait ce qu''il a à faire.', 'Animation d''une réunion d''équipe'),
  ('Mener un groupe', 2, 'Coordonner 3 bénévoles sur un événement', 'la veille, chacun sait ce qu''il fait.', '3 bénévoles coordonnés sur un événement'),
  ('Mener un groupe', 3, 'Former la personne qui prend la suite', 'la prochaine réunion se passe sans toi.', 'Formation de la personne qui a repris la réunion d''équipe')
) AS i(skill, rung, title, success, cv_example) JOIN public.skill_library s ON s.name = i.skill;

COMMIT;
