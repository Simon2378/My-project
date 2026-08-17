-- Catches up any class from yesterday or today whose attendance was never
-- finalized -- expected fallout from login being broken until just now
-- (see the auth investigation earlier: NULL token columns on auth.users,
-- then an infinite-recursion RLS policy), which meant lecturers couldn't
-- log in to start sessions, and the auto-finalize cron job had no
-- profiles it could read either.
--
-- For every timetable entry whose day-of-week matches yesterday or today,
-- and whose scheduled end time has already passed:
--   - if NO session exists for that course on that date at all, creates
--     one backdated to the real class time and marks the whole roster
--     absent (nobody could have scanned in if no session was ever open);
--   - if a session DOES exist but was never closed, closes it via the
--     same close_session_and_mark_absent() function the app itself uses,
--     marking absent whoever never scanned.
-- Classes later today that haven't finished yet are left alone.
--
-- Safe to re-run: already-closed sessions are left untouched, and a
-- session created by an earlier run of this script is found and reused
-- rather than duplicated.
--
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor) for
-- project mnpptzelysmczfautqab.

DO $$
DECLARE
  v_target_date DATE;
  v_entry       RECORD;
  v_class_start TIMESTAMPTZ;
  v_class_end   TIMESTAMPTZ;
  v_dept_id     TEXT;
  v_level       TEXT;
  v_lecturer_id UUID;
  v_session_id  UUID;
  v_marked      INT;
BEGIN
  FOREACH v_target_date IN ARRAY ARRAY[CURRENT_DATE - 1, CURRENT_DATE]
  LOOP
    FOR v_entry IN
      SELECT t.course_id, t.start_time, t.end_time
      FROM timetable_entries t
      WHERE t.day = TRIM(TO_CHAR(v_target_date, 'FMDay'))
    LOOP
      v_class_start := (v_target_date::text || ' ' || v_entry.start_time || ':00+01')::timestamptz;
      v_class_end   := (v_target_date::text || ' ' || v_entry.end_time   || ':00+01')::timestamptz;

      IF v_class_end > NOW() THEN
        RAISE NOTICE 'Skipping % % -- class has not finished yet', v_target_date, v_entry.course_id;
        CONTINUE;
      END IF;

      SELECT c.department_id, c.level, c.lecturer_id
      INTO v_dept_id, v_level, v_lecturer_id
      FROM courses c WHERE c.id = v_entry.course_id;

      IF v_lecturer_id IS NULL THEN
        RAISE NOTICE 'Skipping %: course not found or has no lecturer assigned', v_entry.course_id;
        CONTINUE;
      END IF;

      SELECT s.id INTO v_session_id
      FROM attendance_sessions s
      WHERE s.course_id = v_entry.course_id
        AND s.created_at::date = v_target_date
      ORDER BY s.created_at DESC
      LIMIT 1;

      IF v_session_id IS NULL THEN
        INSERT INTO attendance_sessions (course_id, lecturer_id, created_at, expires_at, closed_at)
        VALUES (v_entry.course_id, v_lecturer_id, v_class_start, v_class_end, v_class_end)
        RETURNING id INTO v_session_id;

        INSERT INTO attendance_records (session_id, course_id, student_profile_id, status, scanned_at)
        SELECT v_session_id, v_entry.course_id, p.id, 'absent', v_class_end
        FROM profiles p
        WHERE p.role = 'student' AND p.department_id = v_dept_id AND p.level = v_level;

        GET DIAGNOSTICS v_marked = ROW_COUNT;
        RAISE NOTICE '% %: no session existed -- created one and marked % student(s) absent', v_target_date, v_entry.course_id, v_marked;
      ELSE
        -- A real session exists (the lecturer did start one -- possibly
        -- late), so trust ITS actual expires_at rather than the
        -- timetable's nominal end time: a late start means the real
        -- 30-minute window can still be legitimately open even after the
        -- timetable's scheduled end time has passed. Only finalize it if
        -- it's genuinely done (already closed, or its own window elapsed).
        IF EXISTS (
          SELECT 1 FROM attendance_sessions s
          WHERE s.id = v_session_id AND s.closed_at IS NULL AND s.expires_at > NOW()
        ) THEN
          RAISE NOTICE '% %: session % is still within its real 30-minute window (started late) -- leaving it for the cron job', v_target_date, v_entry.course_id, v_session_id;
        ELSE
          PERFORM public.close_session_and_mark_absent(v_session_id);
          RAISE NOTICE '% %: closed existing session % and finalized absentees', v_target_date, v_entry.course_id, v_session_id;
        END IF;
      END IF;
    END LOOP;
  END LOOP;
END $$;
