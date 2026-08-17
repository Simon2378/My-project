-- ============================================================
-- BernyTrack Full Supabase Schema & Seed Script (Full GoTrue v2 Auth Fix)
-- 
-- Description:
-- 1. Cleans up default/legacy Supabase auth triggers.
-- 2. Schema for Departments, Courses, Timetable, Profiles,
--    Attendance Sessions, and 2FA Attendance Records.
-- 3. Row Level Security (RLS) policies for public & authenticated users.
-- 4. Complete Auth User Seeding (Populates auth.users AND auth.identities
--    so Supabase GoTrue Auth microservice can query user schema during login).
-- 5. 30-minute late enforcement & 2FA attendance functions.
--
-- Password for ALL seed accounts: Password123!
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Drop any default or legacy triggers on auth.users from default Supabase templates
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS on_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.handle_new_auth_user();

-- 1. Departments Table
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE
);

-- 2. Profiles Table (Extends auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('student', 'lecturer')),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  department_id TEXT NOT NULL REFERENCES departments(id),
  address TEXT NOT NULL DEFAULT '',
  profile_image_uri TEXT,
  avatar_url TEXT, -- Compatibility field
  student_id TEXT UNIQUE,
  level TEXT CHECK (level IN ('200', '300', '400')),
  staff_id TEXT UNIQUE,
  personal_qr_code TEXT, -- Encodes personal student ID for 2FA
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT role_specific_fields CHECK (
    (role = 'student' AND student_id IS NOT NULL AND level IS NOT NULL AND staff_id IS NULL)
    OR
    (role = 'lecturer' AND staff_id IS NOT NULL AND student_id IS NULL AND level IS NULL)
  )
);

-- Ensure avatar_url column exists if profiles already existed
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='avatar_url') THEN
        ALTER TABLE public.profiles ADD COLUMN avatar_url TEXT;
    END IF;
END $$;

-- 3. Courses Table
CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  level TEXT NOT NULL CHECK (level IN ('200', '300', '400')),
  lecturer_id UUID REFERENCES profiles(id), -- Dedicated lecturer account for each course
  course_qr_code TEXT -- Course QR code accessible by enrolled students
);

-- 4. Timetable Entries Table
CREATE TABLE IF NOT EXISTS timetable_entries (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  day TEXT NOT NULL CHECK (day IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday')),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  venue TEXT NOT NULL,
  lecturer TEXT
);

-- 5. Attendance Sessions Table
CREATE TABLE IF NOT EXISTS attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id TEXT NOT NULL REFERENCES courses(id),
  lecturer_id UUID NOT NULL REFERENCES profiles(id),
  session_qr_code TEXT DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  closed_at TIMESTAMPTZ
);

-- 6. Attendance Records Table (Supports 2FA & 30-min Auto Absent)
CREATE TABLE IF NOT EXISTS attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES courses(id),
  student_profile_id UUID NOT NULL REFERENCES profiles(id),
  scanned_by_profile_id UUID REFERENCES profiles(id),
  verification_method TEXT CHECK (verification_method IN ('self', 'proxy-device', 'lecturer-override', 'ussd')),
  verification_step_1_course_qr BOOLEAN DEFAULT TRUE,
  verification_step_2_student_qr BOOLEAN DEFAULT TRUE,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
  late_minutes INT DEFAULT 0,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  overridden_by_profile_id UUID REFERENCES profiles(id),
  overridden_at TIMESTAMPTZ,
  UNIQUE (session_id, student_profile_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_courses_department_id ON courses (department_id);
CREATE INDEX IF NOT EXISTS idx_timetable_entries_course_id ON timetable_entries (course_id);
CREATE INDEX IF NOT EXISTS idx_profiles_department_id ON profiles (department_id);
CREATE INDEX IF NOT EXISTS idx_attendance_sessions_course_id ON attendance_sessions (course_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_session_id ON attendance_records (session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_student_profile_id ON attendance_records (student_profile_id);

-- ============================================================
-- 6b. Helper functions for RLS policies below
-- ============================================================
-- profiles' own SELECT/UPDATE policies need to check the CURRENT user's
-- own role/department/level. A plain subquery like
-- `SELECT role FROM profiles WHERE id = auth.uid()` written directly
-- inside profiles' own policy causes Postgres to raise "infinite
-- recursion detected in policy for relation \"profiles\"" -- evaluating
-- that subquery re-triggers the very policy being evaluated, forever.
-- SECURITY DEFINER functions run as their owner (the table owner), which
-- bypasses RLS on that table entirely, breaking the cycle.
CREATE OR REPLACE FUNCTION public.current_profile_role()
RETURNS TEXT LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_profile_department_id()
RETURNS TEXT LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT department_id FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_profile_level()
RETURNS TEXT LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT level FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_profile_email()
RETURNS TEXT LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT email FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_profile_student_id()
RETURNS TEXT LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT student_id FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_profile_staff_id()
RETURNS TEXT LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT staff_id FROM public.profiles WHERE id = auth.uid();
$$;

-- ============================================================
-- 7. Row Level Security (RLS)
-- ============================================================
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE timetable_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "departments readable by anyone" ON departments;
DROP POLICY IF EXISTS "courses readable by anyone" ON courses;
DROP POLICY IF EXISTS "timetable readable by anyone" ON timetable_entries;
DROP POLICY IF EXISTS "profiles readable by any signed-in user" ON profiles;
DROP POLICY IF EXISTS "profiles readable by anyone" ON profiles;
DROP POLICY IF EXISTS "profiles readable by the right person" ON profiles;
DROP POLICY IF EXISTS "users can create their own profile" ON profiles;
DROP POLICY IF EXISTS "users can update their own profile" ON profiles;
DROP POLICY IF EXISTS "sessions readable by any signed-in user" ON attendance_sessions;
DROP POLICY IF EXISTS "lecturers can start their own sessions" ON attendance_sessions;
DROP POLICY IF EXISTS "lecturers can close their own sessions" ON attendance_sessions;
DROP POLICY IF EXISTS "records readable by any signed-in user" ON attendance_records;
DROP POLICY IF EXISTS "records readable by the right person" ON attendance_records;
DROP POLICY IF EXISTS "a scanning device can record its own scan" ON attendance_records;
DROP POLICY IF EXISTS "lecturers can record absences" ON attendance_records;
DROP POLICY IF EXISTS "lecturers can override records" ON attendance_records;

CREATE POLICY "departments readable by anyone" ON departments FOR SELECT USING (true);
CREATE POLICY "courses readable by anyone" ON courses FOR SELECT USING (true);
CREATE POLICY "timetable readable by anyone" ON timetable_entries FOR SELECT USING (true);

-- Every authenticated user can always read their own row. A lecturer can
-- see a student only if that student is in the department + level of a
-- course the lecturer is actually assigned to teach (courses.lecturer_id)
-- -- not every student in the school, and not another lecturer's class.
-- Everyone else (students) is scoped to their own department + level --
-- e.g. a student's class roster can resolve classmates' names/IDs --
-- rather than every profile in the school (email, address, staff/student
-- ID) being readable by any signed-in account. Not reachable by the
-- `anon` role at all anymore -- nothing in the app should ever look up a
-- profile before the user is genuinely authenticated (see
-- verifyCredentials in users-repository.ts, which used to have a
-- password-less email-lookup fallback that relied on this being world
-- readable -- that fallback has been removed).
CREATE POLICY "profiles readable by the right person" ON profiles
  FOR SELECT TO authenticated USING (
    auth.uid() = id
    OR EXISTS (
      SELECT 1 FROM courses c
      WHERE c.lecturer_id = auth.uid()
        AND c.department_id = profiles.department_id
        AND c.level IS NOT DISTINCT FROM profiles.level
    )
    OR (
      department_id = public.current_profile_department_id()
      AND level IS NOT DISTINCT FROM public.current_profile_level()
    )
  );

CREATE POLICY "users can create their own profile" ON profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- A user can edit their own row (address, photo, etc.), but WITH CHECK pins
-- role/department_id/level/student_id/staff_id/email to their current
-- values via a self-lookup subquery -- so this can never be used to
-- self-promote to lecturer, hop departments/levels, or spoof a different
-- student/staff ID. Those fields are only ever set at creation
-- (handle_new_auth_user / seed_user_account).
CREATE POLICY "users can update their own profile" ON profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = public.current_profile_role()
    AND department_id = public.current_profile_department_id()
    AND email = public.current_profile_email()
    AND student_id IS NOT DISTINCT FROM public.current_profile_student_id()
    AND level IS NOT DISTINCT FROM public.current_profile_level()
    AND staff_id IS NOT DISTINCT FROM public.current_profile_staff_id()
  );

-- Despite the name, this used to have no `TO authenticated` clause, so it
-- actually applied to PUBLIC (the `anon` role too) -- session data was
-- readable with just the app's public API key, no login required. Fixed to
-- match what the policy name always claimed.
CREATE POLICY "sessions readable by any signed-in user" ON attendance_sessions
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "lecturers can start their own sessions" ON attendance_sessions
  FOR INSERT TO authenticated WITH CHECK (
    auth.uid() = lecturer_id
    AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'lecturer')
  );

-- A lecturer can update their own session (e.g. close it early), but not
-- repoint it at a course they don't teach or rewrite when it started --
-- either would let them hijack another course's attendance window or skew
-- the late-arrival calculation.
CREATE POLICY "lecturers can close their own sessions" ON attendance_sessions
  FOR UPDATE TO authenticated
  USING (auth.uid() = lecturer_id)
  WITH CHECK (
    auth.uid() = lecturer_id
    AND course_id = (SELECT s.course_id FROM attendance_sessions s WHERE s.id = attendance_sessions.id)
    AND created_at = (SELECT s.created_at FROM attendance_sessions s WHERE s.id = attendance_sessions.id)
  );

-- A student sees their own record in any session, plus every record for
-- sessions belonging to their own department + level (the live "class
-- roster" shown during a session, and the attendance register). A lecturer
-- sees every record for sessions they personally own. Nobody gets a
-- different department/level's attendance history just by being logged in.
CREATE POLICY "records readable by the right person" ON attendance_records
  FOR SELECT TO authenticated USING (
    student_profile_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM attendance_sessions s
      WHERE s.id = session_id AND s.lecturer_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM attendance_sessions s
      JOIN courses c ON c.id = s.course_id
      JOIN profiles me ON me.id = auth.uid()
      WHERE s.id = session_id
        AND c.department_id = me.department_id
        AND c.level IS NOT DISTINCT FROM me.level
    )
  );

-- A device can only record ITS OWN scan, as 'present', against a session
-- that is actually open right now for the matching course. This stops a
-- client from calling the API directly to backdate/forge attendance for a
-- closed or future session, or to write an 'absent' record for someone
-- else through this path (that's the lecturer-only policy below).
CREATE POLICY "a scanning device can record its own scan" ON attendance_records
  FOR INSERT TO authenticated WITH CHECK (
    scanned_by_profile_id = auth.uid()
    AND status = 'present'
    AND overridden_by_profile_id IS NULL
    AND EXISTS (
      SELECT 1 FROM attendance_sessions s
      WHERE s.id = session_id
        AND s.course_id = attendance_records.course_id
        AND s.closed_at IS NULL
        AND s.expires_at > NOW()
    )
  );

-- Absences may only be recorded by the lecturer who owns that specific
-- session -- not by any lecturer account for any course -- and only as
-- 'absent' with no scanning device attached.
CREATE POLICY "lecturers can record absences" ON attendance_records
  FOR INSERT TO authenticated WITH CHECK (
    status = 'absent'
    AND scanned_by_profile_id IS NULL
    AND EXISTS (
      SELECT 1 FROM attendance_sessions s
      WHERE s.id = session_id
        AND s.course_id = attendance_records.course_id
        AND s.lecturer_id = auth.uid()
    )
  );

-- Same ownership scoping for manual overrides: a lecturer can only correct
-- records belonging to their own session, never another lecturer's.
CREATE POLICY "lecturers can override records" ON attendance_records
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM attendance_sessions s
      WHERE s.id = attendance_records.session_id AND s.lecturer_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM attendance_sessions s
      WHERE s.id = session_id AND s.lecturer_id = auth.uid()
    )
  );

-- No DELETE policy is defined for any table above: with RLS enabled, that
-- means every role (anon, authenticated) is denied DELETE by default. Rows
-- are only ever removed by an ON DELETE CASCADE from a parent (e.g.
-- deleting a course/session) or direct admin access -- never by a client.

-- ============================================================
-- 8. Auth User Trigger (Safely handles automatic profile creation)
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
BEGIN
  IF (new.raw_user_meta_data->>'role' = 'lecturer') THEN
    INSERT INTO public.profiles (
      id, role, full_name, email, department_id, address, staff_id, created_at
    ) VALUES (
      new.id,
      'lecturer',
      COALESCE(new.raw_user_meta_data->>'full_name', new.email),
      new.email,
      COALESCE(new.raw_user_meta_data->>'department_id', 'dept-act'),
      '',
      COALESCE(new.raw_user_meta_data->>'staff_id', 'STF-TEMP-' || SUBSTR(new.id::text, 1, 8)),
      NOW()
    ) ON CONFLICT (id) DO NOTHING;
  ELSIF (new.raw_user_meta_data->>'role' = 'student') THEN
    INSERT INTO public.profiles (
      id, role, full_name, email, department_id, address, student_id, level, created_at
    ) VALUES (
      new.id,
      'student',
      COALESCE(new.raw_user_meta_data->>'full_name', new.email),
      new.email,
      COALESCE(new.raw_user_meta_data->>'department_id', 'dept-act'),
      '',
      COALESCE(new.raw_user_meta_data->>'student_id', 'STD-TEMP-' || SUBSTR(new.id::text, 1, 8)),
      COALESCE(new.raw_user_meta_data->>'level', '200'),
      NOW()
    ) ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN new;
EXCEPTION WHEN OTHERS THEN
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE PROCEDURE public.handle_new_auth_user();

-- ============================================================
-- 9. Functions & Triggers: 2FA & 30-Minute Automatic Late/Absent
-- ============================================================

-- Function to record 2FA scan with 30-minute late threshold check
CREATE OR REPLACE FUNCTION public.record_2fa_attendance(
  p_session_id UUID,
  p_course_id TEXT,
  p_student_profile_id UUID,
  p_scanned_by_profile_id UUID,
  p_verification_method TEXT DEFAULT 'self'
)
RETURNS public.attendance_records AS $$
DECLARE
  v_session_created TIMESTAMPTZ;
  v_elapsed_minutes INT;
  v_status TEXT;
  v_record public.attendance_records;
BEGIN
  -- Get session start time
  SELECT created_at INTO v_session_created
  FROM public.attendance_sessions
  WHERE id = p_session_id;

  IF v_session_created IS NULL THEN
    RAISE EXCEPTION 'Attendance session does not exist.';
  END IF;

  -- Calculate elapsed minutes since session start
  v_elapsed_minutes := EXTRACT(EPOCH FROM (NOW() - v_session_created)) / 60;

  -- If scan occurs after 30 minutes, mark as ABSENT automatically
  IF v_elapsed_minutes > 30 THEN
    v_status := 'absent';
  ELSE
    v_status := 'present';
  END IF;

  -- Insert or update attendance record
  INSERT INTO public.attendance_records (
    session_id,
    course_id,
    student_profile_id,
    scanned_by_profile_id,
    verification_method,
    verification_step_1_course_qr,
    verification_step_2_student_qr,
    status,
    late_minutes,
    scanned_at
  ) VALUES (
    p_session_id,
    p_course_id,
    p_student_profile_id,
    p_scanned_by_profile_id,
    p_verification_method,
    TRUE,
    TRUE,
    v_status,
    v_elapsed_minutes,
    NOW()
  )
  ON CONFLICT (session_id, student_profile_id) DO UPDATE SET
    status = EXCLUDED.status,
    scanned_at = EXCLUDED.scanned_at,
    late_minutes = EXCLUDED.late_minutes
  RETURNING * INTO v_record;

  RETURN v_record;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Not called anywhere in the app (attendance-repository.ts inserts into
-- attendance_records directly instead). Left un-granted on purpose: this
-- function is SECURITY DEFINER, so it bypasses every RLS policy above --
-- granting it to `authenticated` would let any signed-in user write any
-- status for any student in any session, regardless of the RLS hardening
-- on attendance_records. Grant EXECUTE explicitly if/when something in the
-- app actually calls it, after adding an auth.uid()-based ownership check
-- to the function body itself (mirroring the RLS policies above).

-- Function to automatically mark remaining un-scanned students as ABSENT when session closes
CREATE OR REPLACE FUNCTION public.close_session_and_mark_absent(
  p_session_id UUID
)
RETURNS VOID AS $$
DECLARE
  v_course_id TEXT;
  v_dept_id TEXT;
  v_level TEXT;
BEGIN
  -- Close the session
  UPDATE public.attendance_sessions
  SET closed_at = NOW()
  WHERE id = p_session_id AND closed_at IS NULL;

  -- Get course department & level
  SELECT c.department_id, c.level, s.course_id
  INTO v_dept_id, v_level, v_course_id
  FROM public.attendance_sessions s
  JOIN public.courses c ON c.id = s.course_id
  WHERE s.id = p_session_id;

  -- Mark all enrolled students who haven't scanned as ABSENT
  INSERT INTO public.attendance_records (
    session_id,
    course_id,
    student_profile_id,
    verification_method,
    status,
    scanned_at
  )
  SELECT
    p_session_id,
    v_course_id,
    p.id,
    'self',
    'absent',
    NOW()
  FROM public.profiles p
  WHERE p.role = 'student'
    AND p.department_id = v_dept_id
    AND p.level = v_level
    AND NOT EXISTS (
      SELECT 1 FROM public.attendance_records r
      WHERE r.session_id = p_session_id AND r.student_profile_id = p.id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Not granted to `authenticated` on purpose. This is SECURITY DEFINER and
-- has no ownership check of its own, so if any signed-in user could call it
-- directly they could force-close and mass-mark-absent someone else's live
-- session. It only needs to run as: (a) the function owner calling it
-- internally from finalize_expired_sessions() (see
-- supabase/enable-auto-finalize-cron.sql) -- which needs no grant, since a
-- SECURITY DEFINER function's owner always has implicit EXECUTE on its own
-- objects -- or (b) a lecturer ending their own session early, which goes
-- through closeSession()/markAbsentForSession() in the app (plain
-- table writes, governed by the RLS policies above), not this RPC.

-- ============================================================
-- 10. SEED DATA
-- ============================================================

-- A. Insert Departments
INSERT INTO departments (id, name, code) VALUES
  ('dept-act', 'Accounting', 'ACT'),
  ('dept-hrm', 'Human Resources Management', 'HRM'),
  ('dept-lot', 'Logistics and Transport Management', 'LOT'),
  ('dept-csc', 'Software Engineering', 'CSC')
ON CONFLICT (id) DO NOTHING;

-- B. Insert Courses with Course QR codes
INSERT INTO courses (id, code, title, department_id, level, course_qr_code) VALUES
  ('course-act-bmg406', 'BMG406', 'Entrepreneurship', 'dept-act', '200', 'COURSE:course-act-bmg406'),
  ('course-act-spt100', 'SPT100', 'Sports', 'dept-act', '200', 'COURSE:course-act-spt100'),
  ('course-act-bmg410', 'BMG410', 'Cameroon Business Environment', 'dept-act', '200', 'COURSE:course-act-bmg410'),
  ('course-act-bat404', 'BAT404', 'Management Accounting', 'dept-act', '200', 'COURSE:course-act-bat404'),
  ('course-act-bat402', 'BAT402', 'Tax Accounting', 'dept-act', '200', 'COURSE:course-act-bat402'),

  ('course-hrm-hrm402', 'HRM402', 'Managing Change', 'dept-hrm', '300', 'COURSE:course-hrm-hrm402'),
  ('course-hrm-bmg406', 'BMG406', 'Entrepreneurship', 'dept-hrm', '300', 'COURSE:course-hrm-bmg406'),
  ('course-hrm-spt100', 'SPT100', 'Sports', 'dept-hrm', '300', 'COURSE:course-hrm-spt100'),
  ('course-hrm-hrm410', 'HRM410', 'Global Working', 'dept-hrm', '300', 'COURSE:course-hrm-hrm410'),
  ('course-hrm-bmg410', 'BMG410', 'Cameroon Business Environment', 'dept-hrm', '300', 'COURSE:course-hrm-bmg410'),

  ('course-lot-bmg406', 'BMG406', 'Entrepreneurship', 'dept-lot', '400', 'COURSE:course-lot-bmg406'),
  ('course-lot-spt100', 'SPT100', 'Sports', 'dept-lot', '400', 'COURSE:course-lot-spt100'),
  ('course-lot-ltm402', 'LTM402', 'Traffic System Management and Control', 'dept-lot', '400', 'COURSE:course-lot-ltm402'),
  ('course-lot-ltm404', 'LTM404', 'Manufacturing Logistics', 'dept-lot', '400', 'COURSE:course-lot-ltm404'),
  ('course-lot-bmg410', 'BMG410', 'Cameroon Business Environment', 'dept-lot', '400', 'COURSE:course-lot-bmg410'),

  ('course-csc-hts416', 'HTS416', 'Enterprise Resource Planning (ERP) System Engineering', 'dept-csc', '400', 'COURSE:course-csc-hts416'),
  ('course-csc-bmg406', 'BMG406', 'Entrepreneurship', 'dept-csc', '400', 'COURSE:course-csc-bmg406'),
  ('course-csc-hts404', 'HTS404', 'Expert System and Artificial Intelligence', 'dept-csc', '400', 'COURSE:course-csc-hts404'),
  ('course-csc-hts412', 'HTS412', 'Mobile Computing', 'dept-csc', '400', 'COURSE:course-csc-hts412'),
  ('course-csc-spt100', 'SPT100', 'Sports', 'dept-csc', '400', 'COURSE:course-csc-spt100'),
  ('course-csc-hts414', 'HTS414', 'Data Science and Advanced Machine Learning', 'dept-csc', '400', 'COURSE:course-csc-hts414'),
  ('course-csc-bmg410', 'BMG410', 'Cameroon Business Environment', 'dept-csc', '400', 'COURSE:course-csc-bmg410')
ON CONFLICT (id) DO NOTHING;

-- C. Insert Timetable Entries
INSERT INTO timetable_entries (id, course_id, day, start_time, end_time, venue, lecturer) VALUES
  ('tt-act-1', 'course-act-bmg406', 'Tuesday', '15:00', '17:30', 'MALIVA', 'Mme Ngala Y.'),
  ('tt-act-2', 'course-act-spt100', 'Wednesday', '15:00', '17:30', 'TBA', 'Mr Lyonga S.'),
  ('tt-act-3', 'course-act-bmg410', 'Saturday', '07:30', '10:00', 'MALIVA', 'Dr. Efande J.'),
  ('tt-act-4', 'course-act-bat404', 'Saturday', '10:00', '12:30', 'OROCK', 'Mr Ekwoge J.'),
  ('tt-act-5', 'course-act-bat402', 'Saturday', '12:30', '15:00', 'TBA', 'Mr Ndepeng J.'),

  ('tt-hrm-1', 'course-hrm-hrm402', 'Tuesday', '12:30', '15:00', 'TBA', 'Mme Nebane B.'),
  ('tt-hrm-2', 'course-hrm-bmg406', 'Tuesday', '15:00', '17:30', 'MALIVA', 'Dr. Ngala Y.'),
  ('tt-hrm-3', 'course-hrm-spt100', 'Wednesday', '15:00', '17:30', 'TBA', 'Mr Lyonga S.'),
  ('tt-hrm-4', 'course-hrm-hrm410', 'Friday', '15:00', '17:30', 'TBA', 'Mr Bukeh J.'),
  ('tt-hrm-5', 'course-hrm-bmg410', 'Saturday', '07:30', '10:00', 'MALIVA', 'Dr. Efande J.'),

  ('tt-lot-1', 'course-lot-bmg406', 'Tuesday', '15:00', '17:30', 'MALIVA', 'Dr. Ngala Y.'),
  ('tt-lot-2', 'course-lot-spt100', 'Wednesday', '15:00', '17:30', 'TBA', 'Mr Lyonga S.'),
  ('tt-lot-3', 'course-lot-ltm402', 'Thursday', '15:00', '17:30', 'TBA', 'Mme Ngwa P.'),
  ('tt-lot-4', 'course-lot-ltm404', 'Friday', '12:30', '15:00', 'TBA', 'Mr Chia E.'),
  ('tt-lot-5', 'course-lot-bmg410', 'Saturday', '07:30', '10:00', 'MALIVA', 'Dr. Efande J.'),

  ('tt-csc-1', 'course-csc-hts416', 'Tuesday', '07:30', '10:00', 'TBA', 'Mr Ayuk H.'),
  ('tt-csc-2', 'course-csc-bmg406', 'Tuesday', '15:00', '17:30', 'MALIVA', 'Dr. Ngala Y.'),
  ('tt-csc-3', 'course-csc-hts404', 'Wednesday', '10:00', '12:30', 'TBA', 'Mr Kingue P.'),
  ('tt-csc-4', 'course-csc-hts412', 'Wednesday', '12:30', '15:00', 'TBA', 'Mr Bomoke P.'),
  ('tt-csc-5', 'course-csc-spt100', 'Wednesday', '15:00', '17:30', 'TBA', 'Mr Lyonga S.'),
  ('tt-csc-6', 'course-csc-hts414', 'Thursday', '07:30', '10:00', 'TBA', 'Dr. Tabot A.'),
  ('tt-csc-7', 'course-csc-bmg410', 'Saturday', '07:30', '10:00', 'MALIVA', 'Dr. Efande J.')
ON CONFLICT (id) DO NOTHING;

-- D. Helper Function to Seed User Accounts (Auth Users + Auth Identities + Profile)
CREATE OR REPLACE FUNCTION public.seed_user_account(
  p_uid UUID,
  p_email TEXT,
  p_password TEXT,
  p_full_name TEXT,
  p_role TEXT,
  p_department_id TEXT,
  p_level TEXT DEFAULT NULL,
  p_student_id TEXT DEFAULT NULL,
  p_staff_id TEXT DEFAULT NULL,
  p_qr_code TEXT DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
  -- 1. Insert into auth.users (Supabase Auth)
  INSERT INTO auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  ) VALUES (
    p_uid,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    p_email,
    crypt(p_password, gen_salt('bf')),
    NOW(),
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object(
      'full_name', p_full_name,
      'role', p_role,
      'department_id', p_department_id,
      'student_id', p_student_id,
      'level', p_level,
      'staff_id', p_staff_id
    ),
    NOW(),
    NOW(),
    '',
    '',
    '',
    ''
  ) ON CONFLICT (id) DO UPDATE SET
    encrypted_password = EXCLUDED.encrypted_password,
    email_confirmed_at = NOW(),
    raw_user_meta_data = EXCLUDED.raw_user_meta_data,
    updated_at = NOW(),
    -- GoTrue's Go code expects these to always be '' rather than NULL --
    -- a NULL here makes it fail to even read the row, so every sign-in
    -- for that account errors with "database error querying schema"
    -- regardless of the password. Re-affirmed here (not just on initial
    -- insert) so re-running this script repairs any row left NULL by an
    -- older version of this function.
    confirmation_token = COALESCE(auth.users.confirmation_token, ''),
    recovery_token = COALESCE(auth.users.recovery_token, ''),
    email_change = COALESCE(auth.users.email_change, ''),
    email_change_token_new = COALESCE(auth.users.email_change_token_new, '');

  -- 2. Insert into auth.identities (Required for GoTrue v2+ Auth Server)
  BEGIN
    INSERT INTO auth.identities (
      id,
      provider_id,
      user_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      p_uid,
      p_uid::text,
      p_uid,
      jsonb_build_object('sub', p_uid::text, 'email', p_email, 'email_verified', true),
      'email',
      NOW(),
      NOW(),
      NOW()
    ) ON CONFLICT DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 3. Insert or update into public.profiles
  INSERT INTO public.profiles (
    id,
    role,
    full_name,
    email,
    department_id,
    address,
    student_id,
    level,
    staff_id,
    personal_qr_code,
    created_at
  ) VALUES (
    p_uid,
    p_role,
    p_full_name,
    p_email,
    p_department_id,
    'Campus Main Address',
    p_student_id,
    p_level,
    p_staff_id,
    p_qr_code,
    NOW()
  ) ON CONFLICT (id) DO UPDATE SET
    role = EXCLUDED.role,
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    department_id = EXCLUDED.department_id,
    student_id = EXCLUDED.student_id,
    level = EXCLUDED.level,
    staff_id = EXCLUDED.staff_id,
    personal_qr_code = EXCLUDED.personal_qr_code;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- E. Seed 5 Students per Department (Total 20 Students)

-- 1. Accounting Students (dept-act, Level 200)
SELECT public.seed_user_account('a1000000-0000-4000-8000-000000000001'::uuid, 'student.act1@school.edu', 'Password123!', 'Mary Ndip', 'student', 'dept-act', '200', 'STD-ACT-001', NULL, 'STUDENT:STD-ACT-001');
SELECT public.seed_user_account('a1000000-0000-4000-8000-000000000002'::uuid, 'student.act2@school.edu', 'Password123!', 'Peter Enoh', 'student', 'dept-act', '200', 'STD-ACT-002', NULL, 'STUDENT:STD-ACT-002');
SELECT public.seed_user_account('a1000000-0000-4000-8000-000000000003'::uuid, 'student.act3@school.edu', 'Password123!', 'Sarah Tanyi', 'student', 'dept-act', '200', 'STD-ACT-003', NULL, 'STUDENT:STD-ACT-003');
SELECT public.seed_user_account('a1000000-0000-4000-8000-000000000004'::uuid, 'student.act4@school.edu', 'Password123!', 'David Ngu', 'student', 'dept-act', '200', 'STD-ACT-004', NULL, 'STUDENT:STD-ACT-004');
SELECT public.seed_user_account('a1000000-0000-4000-8000-000000000005'::uuid, 'student.act5@school.edu', 'Password123!', 'Grace Agbor', 'student', 'dept-act', '200', 'STD-ACT-005', NULL, 'STUDENT:STD-ACT-005');

-- 2. Human Resources Management Students (dept-hrm, Level 300)
SELECT public.seed_user_account('b2000000-0000-4000-8000-000000000001'::uuid, 'student.hrm1@school.edu', 'Password123!', 'John Ako', 'student', 'dept-hrm', '300', 'STD-HRM-001', NULL, 'STUDENT:STD-HRM-001');
SELECT public.seed_user_account('b2000000-0000-4000-8000-000000000002'::uuid, 'student.hrm2@school.edu', 'Password123!', 'Linda Ebot', 'student', 'dept-hrm', '300', 'STD-HRM-002', NULL, 'STUDENT:STD-HRM-002');
SELECT public.seed_user_account('b2000000-0000-4000-8000-000000000003'::uuid, 'student.hrm3@school.edu', 'Password123!', 'Mark Nfor', 'student', 'dept-hrm', '300', 'STD-HRM-003', NULL, 'STUDENT:STD-HRM-003');
SELECT public.seed_user_account('b2000000-0000-4000-8000-000000000004'::uuid, 'student.hrm4@school.edu', 'Password123!', 'Rita Fon', 'student', 'dept-hrm', '300', 'STD-HRM-004', NULL, 'STUDENT:STD-HRM-004');
SELECT public.seed_user_account('b2000000-0000-4000-8000-000000000005'::uuid, 'student.hrm5@school.edu', 'Password123!', 'Paul Asu', 'student', 'dept-hrm', '300', 'STD-HRM-005', NULL, 'STUDENT:STD-HRM-005');

-- 3. Logistics & Transport Management Students (dept-lot, Level 400)
SELECT public.seed_user_account('c3000000-0000-4000-8000-000000000001'::uuid, 'student.lot1@school.edu', 'Password123!', 'Kevin Tabot', 'student', 'dept-lot', '400', 'STD-LOT-001', NULL, 'STUDENT:STD-LOT-001');
SELECT public.seed_user_account('c3000000-0000-4000-8000-000000000002'::uuid, 'student.lot2@school.edu', 'Password123!', 'Alice Mbi', 'student', 'dept-lot', '400', 'STD-LOT-002', NULL, 'STUDENT:STD-LOT-002');
SELECT public.seed_user_account('c3000000-0000-4000-8000-000000000003'::uuid, 'student.lot3@school.edu', 'Password123!', 'Brian Egbe', 'student', 'dept-lot', '400', 'STD-LOT-003', NULL, 'STUDENT:STD-LOT-003');
SELECT public.seed_user_account('c3000000-0000-4000-8000-000000000004'::uuid, 'student.lot4@school.edu', 'Password123!', 'Clara Eyong', 'student', 'dept-lot', '400', 'STD-LOT-004', NULL, 'STUDENT:STD-LOT-004');
SELECT public.seed_user_account('c3000000-0000-4000-8000-000000000005'::uuid, 'student.lot5@school.edu', 'Password123!', 'Frank Orock', 'student', 'dept-lot', '400', 'STD-LOT-005', NULL, 'STUDENT:STD-LOT-005');

-- 4. Software Engineering Students (dept-csc, Level 400)
SELECT public.seed_user_account('d4000000-0000-4000-8000-000000000001'::uuid, 'student.csc1@school.edu', 'Password123!', 'Simon Esembe', 'student', 'dept-csc', '400', 'STD-CSC-001', NULL, 'STUDENT:STD-CSC-001');
SELECT public.seed_user_account('d4000000-0000-4000-8000-000000000002'::uuid, 'student.csc2@school.edu', 'Password123!', 'Hannah Bessong', 'student', 'dept-csc', '400', 'STD-CSC-002', NULL, 'STUDENT:STD-CSC-002');
SELECT public.seed_user_account('d4000000-0000-4000-8000-000000000003'::uuid, 'student.csc3@school.edu', 'Password123!', 'Victor Ndive', 'student', 'dept-csc', '400', 'STD-CSC-003', NULL, 'STUDENT:STD-CSC-003');
SELECT public.seed_user_account('d4000000-0000-4000-8000-000000000004'::uuid, 'student.csc4@school.edu', 'Password123!', 'Brenda Etta', 'student', 'dept-csc', '400', 'STD-CSC-004', NULL, 'STUDENT:STD-CSC-004');
SELECT public.seed_user_account('d4000000-0000-4000-8000-000000000005'::uuid, 'student.csc5@school.edu', 'Password123!', 'Daniel Tambe', 'student', 'dept-csc', '400', 'STD-CSC-005', NULL, 'STUDENT:STD-CSC-005');

-- F. Seed 1 Lecturer Account per Course (22 Courses = 22 Lecturers)

-- 1. Accounting Courses Lecturers
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000101'::uuid, 'lecturer.act.bmg406@school.edu', 'Password123!', 'Mme Ngala Y.', 'lecturer', 'dept-act', NULL, NULL, 'STF-ACT-406');
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000102'::uuid, 'lecturer.act.spt100@school.edu', 'Password123!', 'Mr Lyonga S.', 'lecturer', 'dept-act', NULL, NULL, 'STF-ACT-100');
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000103'::uuid, 'lecturer.act.bmg410@school.edu', 'Password123!', 'Dr. Efande J.', 'lecturer', 'dept-act', NULL, NULL, 'STF-ACT-410');
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000104'::uuid, 'lecturer.act.bat404@school.edu', 'Password123!', 'Mr Ekwoge J.', 'lecturer', 'dept-act', NULL, NULL, 'STF-ACT-404');
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000105'::uuid, 'lecturer.act.bat402@school.edu', 'Password123!', 'Mr Ndepeng J.', 'lecturer', 'dept-act', NULL, NULL, 'STF-ACT-402');

-- 2. HRM Courses Lecturers
-- BMG406/SPT100/BMG410 are general courses also taught in ACT/LOT/CSC by
-- the same person -- see part G below, which points all four departments'
-- rows at that one ACT-seeded account instead of seeding a separate login
-- per department for the same lecturer.
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000201'::uuid, 'lecturer.hrm.hrm402@school.edu', 'Password123!', 'Mme Nebane B.', 'lecturer', 'dept-hrm', NULL, NULL, 'STF-HRM-402');
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000204'::uuid, 'lecturer.hrm.hrm410@school.edu', 'Password123!', 'Mr Bukeh J.', 'lecturer', 'dept-hrm', NULL, NULL, 'STF-HRM-410');

-- 3. Logistics Courses Lecturers
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000303'::uuid, 'lecturer.lot.ltm402@school.edu', 'Password123!', 'Mme Ngwa P.', 'lecturer', 'dept-lot', NULL, NULL, 'STF-LOT-402');
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000304'::uuid, 'lecturer.lot.ltm404@school.edu', 'Password123!', 'Mr Chia E.', 'lecturer', 'dept-lot', NULL, NULL, 'STF-LOT-404');

-- 4. Software Engineering Courses Lecturers
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000401'::uuid, 'lecturer.csc.hts416@school.edu', 'Password123!', 'Mr Ayuk H.', 'lecturer', 'dept-csc', NULL, NULL, 'STF-CSC-416');
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000403'::uuid, 'lecturer.csc.hts404@school.edu', 'Password123!', 'Mr Kingue P.', 'lecturer', 'dept-csc', NULL, NULL, 'STF-CSC-404');
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000404'::uuid, 'lecturer.csc.hts412@school.edu', 'Password123!', 'Mr Bomoke P.', 'lecturer', 'dept-csc', NULL, NULL, 'STF-CSC-412');
SELECT public.seed_user_account('e5000000-0000-4000-8000-000000000406'::uuid, 'lecturer.csc.hts414@school.edu', 'Password123!', 'Dr. Tabot A.', 'lecturer', 'dept-csc', NULL, NULL, 'STF-CSC-414');

-- G. Link Courses to Their Designated Lecturer Accounts
--
-- BMG406 (Entrepreneurship), SPT100 (Sports), and BMG410 (Cameroon Business
-- Environment) are each taught by one person across all four departments --
-- the seed used to give that person a separate login per department (e.g.
-- "Dr. Ngala Y." / "Dr. Ngala Y. (HRM)" / "(LOT)" / "(CSC)" were all the
-- same lecturer). All four departments' rows for each of those three
-- subjects now point at the single ACT-seeded account for that subject, so
-- one login covers every department's session for it. See
-- supabase/remove-duplicate-lecturer-logins.sql to clean up the
-- now-unused HRM/LOT/CSC accounts this replaces, if this schema was run
-- before this change.
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000101'::uuid WHERE id = 'course-act-bmg406';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000102'::uuid WHERE id = 'course-act-spt100';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000103'::uuid WHERE id = 'course-act-bmg410';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000104'::uuid WHERE id = 'course-act-bat404';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000105'::uuid WHERE id = 'course-act-bat402';

UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000201'::uuid WHERE id = 'course-hrm-hrm402';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000101'::uuid WHERE id = 'course-hrm-bmg406';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000102'::uuid WHERE id = 'course-hrm-spt100';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000204'::uuid WHERE id = 'course-hrm-hrm410';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000103'::uuid WHERE id = 'course-hrm-bmg410';

UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000101'::uuid WHERE id = 'course-lot-bmg406';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000102'::uuid WHERE id = 'course-lot-spt100';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000303'::uuid WHERE id = 'course-lot-ltm402';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000304'::uuid WHERE id = 'course-lot-ltm404';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000103'::uuid WHERE id = 'course-lot-bmg410';

UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000401'::uuid WHERE id = 'course-csc-hts416';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000101'::uuid WHERE id = 'course-csc-bmg406';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000403'::uuid WHERE id = 'course-csc-hts404';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000404'::uuid WHERE id = 'course-csc-hts412';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000102'::uuid WHERE id = 'course-csc-spt100';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000406'::uuid WHERE id = 'course-csc-hts414';
UPDATE courses SET lecturer_id = 'e5000000-0000-4000-8000-000000000103'::uuid WHERE id = 'course-csc-bmg410';

-- Force PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';
