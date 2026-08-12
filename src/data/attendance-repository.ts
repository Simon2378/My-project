// This file is the core of the whole attendance feature: starting/ending a
// lecturer's session, turning session/student data into QR codes and back,
// recording who checked in, and auto-marking absentees once time's up.

import {
    findStudentByStudentId,
    listStudentsForDepartmentLevel,
} from "@/data/users-repository";
import { supabase } from "@/types/lib/supabase";
import {
    AttendanceRecord,
    AttendanceSession,
    AttendanceStatus,
    Level,
    VerificationMethod,
} from "@/types/models";

// How long the attendance window stays open after a lecturer starts a
// session: students can scan in any time during these 30 minutes; once it
// closes, whoever hasn't scanned gets auto-marked absent (see
// markAbsentForSession below).
const SESSION_LIFETIME_MS = 30 * 60 * 1000;

// The kinds of QR codes this app ever shows or scans:
// - 'course': fixed and permanent for that course — the same image every
//   time, so it can be printed or left displayed. Scanning it only
//   succeeds while a lecturer has an active session open for that course
//   (see validateCourseScan below).
// - 'department': fixed for a department and its level, so a lecturer can
//   display the department QR instead of a course QR. It resolves to an
//   active session in the same department when students scan it.
// - 'student-id': shown on a student's profile (their "ID card"), identifies who they are.
// Encoding it as JSON.stringify'd text is what actually goes into the QR image/scanner.
export type QrPayload =
  | { kind: "course"; courseId: string }
  | { kind: "department"; departmentId: string }
  | { kind: "student-id"; studentId: string };

export function encodeQrPayload(payload: QrPayload): string {
  if (payload.kind === "course") return `course:${payload.courseId}`;
  if (payload.kind === "department")
    return `department:${payload.departmentId}`;
  return `student:${payload.studentId}`;
}

// Turns raw scanned text back into a QrPayload, or null if it's not a QR
// code this app generated (e.g. someone scanned a random QR code from the internet).
// It supports both the older JSON payload format and the newer compact
// text format so existing QR codes still keep working.
export function decodeQrPayload(raw: string): QrPayload | null {
  const value = raw.trim();

  if (!value) return null;

  if (value.startsWith("{")) {
    try {
      const parsed = JSON.parse(value);
      if (parsed?.kind === "course" && parsed.courseId) return parsed;
      if (parsed?.kind === "department" && parsed.departmentId) return parsed;
      if (parsed?.kind === "student-id" && parsed.studentId) return parsed;
    } catch {
      // fall through to the compact format parser below
    }
  }

  const [kind, id] = value.split(":");
  if (kind === "course" && id) {
    return { kind: "course", courseId: id };
  }
  if (kind === "department" && id) {
    return { kind: "department", departmentId: id };
  }
  if (kind === "student" && id) {
    return { kind: "student-id", studentId: id };
  }

  return null;
}

type AttendanceSessionRow = {
  id: string;
  course_id: string;
  lecturer_id: string;
  created_at: string;
  expires_at: string;
  closed_at: string | null;
};

type AttendanceRecordRow = {
  id: string;
  session_id: string;
  course_id: string;
  student_profile_id: string;
  scanned_by_profile_id: string | null;
  verification_method: VerificationMethod | null;
  status: AttendanceStatus;
  scanned_at: string;
  overridden_by_profile_id: string | null;
  overridden_at: string | null;
};

type AttendanceRecordRowWithStudent = AttendanceRecordRow & {
  student: { student_id: string } | null;
};

function mapSessionRow(row: AttendanceSessionRow): AttendanceSession {
  return {
    id: row.id,
    courseId: row.course_id,
    lecturerId: row.lecturer_id,
    createdAt: Date.parse(row.created_at),
    expiresAt: Date.parse(row.expires_at),
    closedAt: row.closed_at ? Date.parse(row.closed_at) : null,
  };
}

function mapRecordRow(
  row: AttendanceRecordRow,
  studentId: string,
): AttendanceRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    courseId: row.course_id,
    studentId,
    scannedByAccountId: row.scanned_by_profile_id,
    verificationMethod: row.verification_method,
    status: row.status,
    scannedAt: Date.parse(row.scanned_at),
    overriddenByLecturerId: row.overridden_by_profile_id ?? undefined,
    overriddenAt: row.overridden_at ? Date.parse(row.overridden_at) : undefined,
  };
}

async function listSessions(): Promise<AttendanceSession[]> {
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapSessionRow(row as AttendanceSessionRow));
}

async function listRecords(): Promise<AttendanceRecord[]> {
  const { data, error } = await supabase
    .from("attendance_records")
    .select("*, student:student_profile_id(student_id)");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) =>
    mapRecordRow(
      row as AttendanceRecordRowWithStudent,
      (row as AttendanceRecordRowWithStudent).student?.student_id ?? "",
    ),
  );
}

// Called when a lecturer taps "Start Session" — this is treated as the
// start of class. This is what actually opens the 30-minute window;
// the course's QR code itself never changes (see encodeQrPayload above).
export async function createSession(
  courseId: string,
  lecturerId: string,
): Promise<AttendanceSession> {
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS).toISOString();
  const payloadWithQr = {
    course_id: courseId,
    lecturer_id: lecturerId,
    expires_at: expiresAt,
    session_qr_code: `session:${courseId}:${Date.now()}`,
  };
  const legacyPayload = {
    course_id: courseId,
    lecturer_id: lecturerId,
    expires_at: expiresAt,
  };

  const attempts = [payloadWithQr, legacyPayload] as const;
  let lastError: Error | null = null;

  for (const payload of attempts) {
    const { data, error } = await supabase
      .from("attendance_sessions")
      .insert([payload])
      .select("*")
      .single();

    if (!error && data) {
      return mapSessionRow(data as AttendanceSessionRow);
    }

    lastError = new Error(error?.message ?? "Unable to create session.");
    const message = error?.message?.toLowerCase() ?? "";
    const isSchemaMismatch =
      message.includes("session_qr_code") ||
      message.includes("does not exist") ||
      message.includes("column") ||
      error?.code === "42703";

    if (payload === payloadWithQr && isSchemaMismatch) {
      continue;
    }

    break;
  }

  throw lastError ?? new Error("Unable to create session.");
}

// Called when a lecturer taps "End Session" early (before the 30 minutes are up).
export async function closeSession(sessionId: string): Promise<void> {
  const { error } = await supabase
    .from("attendance_sessions")
    .update({ closed_at: new Date().toISOString() })
    .eq("id", sessionId);
  if (error) throw new Error(error.message);
}

export async function findSession(
  sessionId: string,
): Promise<AttendanceSession | undefined> {
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*")
    .eq("id", sessionId)
    .limit(1)
    .single();
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  return data ? mapSessionRow(data as AttendanceSessionRow) : undefined;
}

// Used by the lecturer's Session screen: if they navigate away and come
// back (or pick the same course again), this finds the still-running
// session instead of making them start a brand new one.
export async function getActiveSessionForCourse(
  courseId: string,
): Promise<AttendanceSession | undefined> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*")
    .eq("course_id", courseId)
    .is("closed_at", null)
    .gt("expires_at", now)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  return data && data.length > 0
    ? mapSessionRow(data[0] as AttendanceSessionRow)
    : undefined;
}

export async function getActiveSessionForDepartment(
  departmentId: string,
): Promise<AttendanceSession | undefined> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*, course:course_id(id, department_id)")
    .is("closed_at", null)
    .gt("expires_at", now);
  if (error && error.code !== "PGRST116") throw new Error(error.message);

  const activeSessions = (data ?? [])
    .map(
      (row) =>
        row as AttendanceSessionRow & {
          course?: { id: string; department_id: string } | null;
        },
    )
    .filter((row) => row.course?.department_id === departmentId)
    .map(mapSessionRow)
    .sort((a, b) => b.createdAt - a.createdAt);
  return activeSessions[0];
}

export type ScanCourseResult =
  | { ok: true; session: AttendanceSession }
  | { ok: false; reason: "no-active-session" };

export async function validateCourseScan(
  courseId: string,
): Promise<ScanCourseResult> {
  const session = await getActiveSessionForCourse(courseId);
  if (!session) return { ok: false, reason: "no-active-session" };
  return { ok: true, session };
}

export async function validateDepartmentScan(
  departmentId: string,
): Promise<ScanCourseResult> {
  const session = await getActiveSessionForDepartment(departmentId);
  if (!session) return { ok: false, reason: "no-active-session" };
  return { ok: true, session };
}

// Used when validateCourseScan/validateDepartmentScan come back empty, so
// the Scan screen can explain *why* instead of a generic "no session open":
// finds the most recent session for the course regardless of whether it's
// still open, so the caller can tell whether class never started today, or
// already ran and closed.
export async function getLatestSessionForCourse(
  courseId: string,
): Promise<AttendanceSession | undefined> {
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*")
    .eq("course_id", courseId)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  return data && data.length > 0
    ? mapSessionRow(data[0] as AttendanceSessionRow)
    : undefined;
}

export async function getLatestSessionForDepartment(
  departmentId: string,
): Promise<AttendanceSession | undefined> {
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*, course:course_id(id, department_id)")
    .order("created_at", { ascending: false });
  if (error && error.code !== "PGRST116") throw new Error(error.message);

  const match = (data ?? [])
    .map(
      (row) =>
        row as AttendanceSessionRow & {
          course?: { id: string; department_id: string } | null;
        },
    )
    .find((row) => row.course?.department_id === departmentId);
  return match ? mapSessionRow(match) : undefined;
}

// Looks up one specific student's own record in a session by their account
// id (not their scanned studentId) — used to tell a student their own
// present/absent status for a session that's already closed.
export async function findRecordForStudentAccount(
  sessionId: string,
  studentAccountId: string,
): Promise<AttendanceRecord | undefined> {
  const { data, error } = await supabase
    .from("attendance_records")
    .select("*, student:student_profile_id(student_id)")
    .eq("session_id", sessionId)
    .eq("student_profile_id", studentAccountId)
    .limit(1);
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  if (!data || data.length === 0) return undefined;
  const row = data[0] as AttendanceRecordRowWithStudent;
  return mapRecordRow(row, row.student?.student_id ?? "");
}

// Every session ever held for a course (live, closed, or expired),
// earliest first — this is what turns into the "W1, W2, …" columns on
// the attendance register (see screens/attendance-register-screen.tsx).
export async function listSessionsForCourse(
  courseId: string,
): Promise<AttendanceSession[]> {
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*")
    .eq("course_id", courseId)
    .order("created_at", { ascending: true });
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  return (data ?? []).map((row) => mapSessionRow(row as AttendanceSessionRow));
}

export type RecordAttendanceResult =
  | { ok: true; record: AttendanceRecord }
  | { ok: false; reason: "already-marked" | "session-inactive" };

// Step 2 of the student's scan flow: after scanning the student ID QR,
// this actually writes the attendance record as 'present'. `studentId`
// comes from the scanned QR (whoever's ID card it is), while
// `scannedByAccountId` is whichever account is logged into the phone doing
// the scanning — these can be different people, which is exactly what
// makes the "borrow a friend's phone" case work.
export async function recordAttendance(
  session: AttendanceSession,
  studentId: string,
  scannedByAccountId: string,
  verificationMethod: VerificationMethod,
): Promise<RecordAttendanceResult> {
  if (session.closedAt || session.expiresAt < Date.now()) {
    return { ok: false, reason: "session-inactive" };
  }

  const student = await findStudentByStudentId(studentId);
  if (!student) {
    return { ok: false, reason: "session-inactive" };
  }

  const { data: existing, error: fetchError } = await supabase
    .from("attendance_records")
    .select("*")
    .eq("session_id", session.id)
    .eq("student_profile_id", student.id)
    .limit(1);
  if (fetchError && fetchError.code !== "PGRST116")
    throw new Error(fetchError.message);
  if (existing && existing.length > 0) {
    return { ok: false, reason: "already-marked" };
  }

  const record: AttendanceRecord = {
    id: "",
    sessionId: session.id,
    courseId: session.courseId,
    studentId,
    scannedByAccountId,
    verificationMethod,
    status: "present",
    scannedAt: Date.now(),
  };

  const { data, error } = await supabase
    .from("attendance_records")
    .insert([
      {
        session_id: session.id,
        course_id: session.courseId,
        student_profile_id: student.id,
        scanned_by_profile_id: scannedByAccountId,
        verification_method: verificationMethod,
        status: "present",
        scanned_at: new Date(record.scannedAt).toISOString(),
      },
    ])
    .select("*")
    .single();

  if (error || !data)
    throw new Error(error?.message ?? "Unable to save attendance record.");
  return { ok: true, record: mapRecordRow(data, studentId) };
}

// Called once a session's 30-minute window closes (whether it timed out or
// the lecturer ended it early) — see the auto-finalize effect in
// lecturer-session-screen.tsx. Looks up every student in the course's
// department + level (the "roster"), and for anyone who doesn't already
// have a record for this session, writes an 'absent' record. Safe to call
// more than once for the same session — students who already have a
// record (present OR already-marked absent) are skipped, so it never
// creates duplicates.
export async function markAbsentForSession(
  session: AttendanceSession,
  departmentId: string,
  level: Level,
): Promise<void> {
  const [roster, existingRecords] = await Promise.all([
    listStudentsForDepartmentLevel(departmentId, level),
    listRecordsForSession(session.id),
  ]);

  const alreadyHasRecord = new Set(
    existingRecords.map((record) => record.studentId),
  );
  const missing = roster.filter(
    (student) => !alreadyHasRecord.has(student.studentId),
  );
  if (missing.length === 0) return;

  const absentInserts = missing.map((student) => ({
    session_id: session.id,
    course_id: session.courseId,
    student_profile_id: student.id,
    scanned_by_profile_id: null,
    verification_method: null,
    status: "absent" as const,
    scanned_at: new Date().toISOString(),
  }));

  if (absentInserts.length === 0) return;

  const { error } = await supabase
    .from("attendance_records")
    .insert(absentInserts);
  if (error) throw new Error(error.message);
}

// Lets a lecturer manually correct a student's status after the session
// has closed — e.g. flipping an auto-marked absence to present because the
// student had a valid justification, or the reverse. Once the 30-minute
// window is over, students can no longer scan their way into a session
// (validateCourseScan/recordAttendance both reject a closed/expired
// session) — this is the *only* way a record changes after that point, and
// it always goes through a lecturer, never a student scan.
export async function setAttendanceStatus(
  session: AttendanceSession,
  studentId: string,
  status: AttendanceStatus,
  lecturerId: string,
): Promise<AttendanceRecord> {
  const student = await findStudentByStudentId(studentId);
  if (!student) {
    throw new Error("Student not found.");
  }

  const { data: existing, error: fetchError } = await supabase
    .from("attendance_records")
    .select("*")
    .eq("session_id", session.id)
    .eq("student_profile_id", student.id)
    .limit(1);
  if (fetchError && fetchError.code !== "PGRST116")
    throw new Error(fetchError.message);

  const now = new Date().toISOString();
  const verificationMethod = status === "present" ? "lecturer-override" : null;

  if (!existing || existing.length === 0) {
    const { data, error } = await supabase
      .from("attendance_records")
      .insert([
        {
          session_id: session.id,
          course_id: session.courseId,
          student_profile_id: student.id,
          scanned_by_profile_id: null,
          verification_method: verificationMethod,
          status,
          scanned_at: now,
          overridden_by_profile_id: lecturerId,
          overridden_at: now,
        },
      ])
      .select("*")
      .single();

    if (error || !data)
      throw new Error(error?.message ?? "Unable to save attendance status.");
    return mapRecordRow(data, studentId);
  }

  const { data, error } = await supabase
    .from("attendance_records")
    .update({
      status,
      verification_method: verificationMethod,
      overridden_by_profile_id: lecturerId,
      overridden_at: now,
    })
    .eq("id", existing[0].id)
    .select("*")
    .single();

  if (error || !data)
    throw new Error(error?.message ?? "Unable to update attendance status.");
  return mapRecordRow(data, studentId);
}

// Used by the lecturer's Session screen to show the live "who's checked
// in"/"who's absent" lists.
export async function listRecordsForSession(
  sessionId: string,
): Promise<AttendanceRecord[]> {
  const { data, error } = await supabase
    .from("attendance_records")
    .select("*, student:student_profile_id(student_id)")
    .eq("session_id", sessionId);
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  return (data ?? []).map((row) =>
    mapRecordRow(
      row as AttendanceRecordRowWithStudent,
      (row as AttendanceRecordRowWithStudent).student?.student_id ?? "",
    ),
  );
}

// Not used yet in a screen, but available for a future "my attendance history" view.
export async function listRecordsForStudent(
  studentId: string,
): Promise<AttendanceRecord[]> {
  const student = await findStudentByStudentId(studentId);
  if (!student) return [];

  const { data, error } = await supabase
    .from("attendance_records")
    .select("*")
    .eq("student_profile_id", student.id);
  if (error && error.code !== "PGRST116") throw new Error(error.message);

  return (data ?? []).map((row) =>
    mapRecordRow(row as AttendanceRecordRow, studentId),
  );
}
