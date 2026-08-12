-- One-off backfill for 2026-08-08: the QR code was rendering with inverted
-- colors in dark mode (see src/components/qr-code.tsx), so scanning was
-- unreliable all morning and no lecturer ever started a session for these
-- classes. Nobody scanned in, so this marks the whole roster absent for
-- each one and closes it out, using the same 30-minute session window the
-- app itself uses (see SESSION_LIFETIME_MS in src/data/attendance-repository.ts).
--
-- Excludes BAT402 (12:30-15:00) since it had not started yet at the time
-- this was written -- run that one normally through the app instead.
--
-- Safe to re-run: skips any course that already has a session created today.
--
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor) for project
-- mnpptzelysmczfautqab.

DO $$
DECLARE
  v_dept_id     TEXT;
  v_level       TEXT;
  v_lecturer_id UUID;
  v_session_id  UUID;
  v_marked      INT;
  v_classes     RECORD;
BEGIN
  FOR v_classes IN
    SELECT * FROM (VALUES
      ('course-act-bmg410', '2026-08-08 07:30:00+01'::timestamptz, '2026-08-08 08:00:00+01'::timestamptz),
      ('course-hrm-bmg410', '2026-08-08 07:30:00+01'::timestamptz, '2026-08-08 08:00:00+01'::timestamptz),
      ('course-lot-bmg410', '2026-08-08 07:30:00+01'::timestamptz, '2026-08-08 08:00:00+01'::timestamptz),
      ('course-csc-bmg410', '2026-08-08 07:30:00+01'::timestamptz, '2026-08-08 08:00:00+01'::timestamptz),
      ('course-act-bat404', '2026-08-08 10:00:00+01'::timestamptz, '2026-08-08 10:30:00+01'::timestamptz)
    ) AS t(course_id, class_start, class_end)
  LOOP
    SELECT c.department_id, c.level, c.lecturer_id
    INTO v_dept_id, v_level, v_lecturer_id
    FROM courses c WHERE c.id = v_classes.course_id;

    IF v_lecturer_id IS NULL THEN
      RAISE NOTICE 'Skipping %: course not found or has no lecturer assigned', v_classes.course_id;
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM attendance_sessions s
      WHERE s.course_id = v_classes.course_id
        AND s.created_at::date = v_classes.class_start::date
    ) THEN
      RAISE NOTICE 'Skipping %: a session already exists for today', v_classes.course_id;
      CONTINUE;
    END IF;

    INSERT INTO attendance_sessions (course_id, lecturer_id, created_at, expires_at, closed_at)
    VALUES (v_classes.course_id, v_lecturer_id, v_classes.class_start, v_classes.class_end, v_classes.class_end)
    RETURNING id INTO v_session_id;

    INSERT INTO attendance_records (session_id, course_id, student_profile_id, status, scanned_at)
    SELECT v_session_id, v_classes.course_id, p.id, 'absent', v_classes.class_end
    FROM profiles p
    WHERE p.role = 'student' AND p.department_id = v_dept_id AND p.level = v_level;

    GET DIAGNOSTICS v_marked = ROW_COUNT;
    RAISE NOTICE 'Marked % student(s) absent for % (session %)', v_marked, v_classes.course_id, v_session_id;
  END LOOP;
END $$;
