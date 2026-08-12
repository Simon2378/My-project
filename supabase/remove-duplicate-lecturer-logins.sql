-- Cleanup companion to the lecturer-login consolidation in schema.sql:
-- BMG406 (Entrepreneurship), SPT100 (Sports), and BMG410 (Cameroon
-- Business Environment) each used to get a separate lecturer login per
-- department, even though the same person teaches all four sections (the
-- names gave it away -- "Dr. Ngala Y." / "Dr. Ngala Y. (HRM)" / "(LOT)" /
-- "(CSC)" were all one lecturer). schema.sql now points every department's
-- row for those three subjects at a single account each, so the other
-- nine HRM/LOT/CSC accounts below are no longer referenced by any course.
--
-- This only deletes an account if NOTHING still references it (no course,
-- no attendance session they started, no record they scanned/overrode).
-- Anything with history is left alone and reported via NOTICE instead --
-- so this can't silently break a foreign-key reference or erase a real
-- historical attribution.
--
-- Run this in the Supabase SQL Editor for project mnpptzelysmczfautqab,
-- AFTER re-running schema.sql (so the courses table is already repointed
-- at the kept accounts). Safe to re-run.

DO $$
DECLARE
  v_id UUID;
  v_email TEXT;
  v_ids UUID[] := ARRAY[
    'e5000000-0000-4000-8000-000000000202'::uuid, -- lecturer.hrm.bmg406@school.edu
    'e5000000-0000-4000-8000-000000000203'::uuid, -- lecturer.hrm.spt100@school.edu
    'e5000000-0000-4000-8000-000000000205'::uuid, -- lecturer.hrm.bmg410@school.edu
    'e5000000-0000-4000-8000-000000000301'::uuid, -- lecturer.lot.bmg406@school.edu
    'e5000000-0000-4000-8000-000000000302'::uuid, -- lecturer.lot.spt100@school.edu
    'e5000000-0000-4000-8000-000000000305'::uuid, -- lecturer.lot.bmg410@school.edu
    'e5000000-0000-4000-8000-000000000402'::uuid, -- lecturer.csc.bmg406@school.edu
    'e5000000-0000-4000-8000-000000000405'::uuid, -- lecturer.csc.spt100@school.edu
    'e5000000-0000-4000-8000-000000000407'::uuid  -- lecturer.csc.bmg410@school.edu
  ];
BEGIN
  FOREACH v_id IN ARRAY v_ids LOOP
    SELECT email INTO v_email FROM public.profiles WHERE id = v_id;
    IF v_email IS NULL THEN
      RAISE NOTICE 'Skipping %: no profile found (already removed?)', v_id;
      CONTINUE;
    END IF;

    IF EXISTS (SELECT 1 FROM public.courses WHERE lecturer_id = v_id)
      OR EXISTS (SELECT 1 FROM public.attendance_sessions WHERE lecturer_id = v_id)
      OR EXISTS (
        SELECT 1 FROM public.attendance_records
        WHERE scanned_by_profile_id = v_id OR overridden_by_profile_id = v_id
      )
    THEN
      RAISE NOTICE 'Skipping % (%): still referenced by a course or attendance history -- not deleted', v_id, v_email;
      CONTINUE;
    END IF;

    DELETE FROM public.profiles WHERE id = v_id;
    DELETE FROM auth.identities WHERE user_id = v_id;
    DELETE FROM auth.users WHERE id = v_id;
    RAISE NOTICE 'Removed unused duplicate login % (%)', v_id, v_email;
  END LOOP;
END $$;
