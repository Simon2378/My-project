-- Makes the 30-minute auto-absent close-out run on the database itself,
-- on a schedule, instead of depending on the lecturer's app staying open
-- on the Session screen for the full 30 minutes (see SESSION_LIFETIME_MS in
-- src/data/attendance-repository.ts and the auto-finalize effect in
-- src/screens/lecturer-session-screen.tsx). That client-side timer is why
-- some sessions never got their absentees marked -- if the app isn't open
-- and running when expires_at passes, nothing closes the session.
--
-- This reuses the close_session_and_mark_absent() function already defined
-- in schema.sql, just calls it automatically for every session past its
-- expiry, once a minute, from the database side.
--
-- Run this once in the Supabase SQL Editor (Dashboard -> SQL Editor) for
-- project mnpptzelysmczfautqab. Safe to re-run.

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
-- If the line above errors with a permissions message, enable "pg_cron"
-- first via Dashboard -> Database -> Extensions, then re-run this file.

CREATE OR REPLACE FUNCTION public.finalize_expired_sessions()
RETURNS VOID AS $$
DECLARE
  v_session RECORD;
BEGIN
  FOR v_session IN
    SELECT id FROM public.attendance_sessions
    WHERE closed_at IS NULL AND expires_at <= NOW()
  LOOP
    PERFORM public.close_session_and_mark_absent(v_session.id);
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'finalize-expired-attendance-sessions') THEN
    PERFORM cron.unschedule('finalize-expired-attendance-sessions');
  END IF;
END $$;

SELECT cron.schedule(
  'finalize-expired-attendance-sessions',
  '* * * * *', -- every minute
  $$SELECT public.finalize_expired_sessions();$$
);

-- Verify it's scheduled:
-- SELECT * FROM cron.job WHERE jobname = 'finalize-expired-attendance-sessions';
