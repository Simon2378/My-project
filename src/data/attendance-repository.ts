// This file is the core of the whole attendance feature: starting/ending a
// lecturer's session, turning session/student data into QR codes and back,
// recording who checked in, and auto-marking absentees once time's up.

import { createId } from '@/data/id';
import { getJSON, setJSON, StorageKeys } from '@/data/storage';
import { listStudentsForDepartmentLevel } from '@/data/users-repository';
import { AttendanceRecord, AttendanceSession, AttendanceStatus, Level, VerificationMethod } from '@/types/models';

// How long the attendance window stays open after a lecturer starts a
// session: students can scan in any time during these 30 minutes; once it
// closes, whoever hasn't scanned gets auto-marked absent (see
// markAbsentForSession below).
const SESSION_LIFETIME_MS = 30 * 60 * 1000;

// The two kinds of QR codes this app ever shows or scans:
// - 'course': fixed and permanent for that course — the same image every
//   time, so it can be printed or left displayed. Scanning it only
//   succeeds while a lecturer has an active session open for that course
//   (see validateCourseScan below).
// - 'student-id': shown on a student's profile (their "ID card"), identifies who they are.
// Encoding it as JSON.stringify'd text is what actually goes into the QR image/scanner.
export type QrPayload = { kind: 'course'; courseId: string } | { kind: 'student-id'; studentId: string };

export function encodeQrPayload(payload: QrPayload): string {
  return JSON.stringify(payload);
}

// Turns raw scanned text back into a QrPayload, or null if it's not a QR
// code this app generated (e.g. someone scanned a random QR code from the internet).
export function decodeQrPayload(raw: string): QrPayload | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.kind === 'course' && parsed.courseId) return parsed;
    if (parsed?.kind === 'student-id' && parsed.studentId) return parsed;
    return null;
  } catch {
    return null;
  }
}

async function listSessions(): Promise<AttendanceSession[]> {
  return getJSON<AttendanceSession[]>(StorageKeys.sessions, []);
}

async function listRecords(): Promise<AttendanceRecord[]> {
  return getJSON<AttendanceRecord[]>(StorageKeys.records, []);
}

// Called when a lecturer taps "Start Session" — this is treated as the
// start of class. This is what actually opens the 30-minute window;
// the course's QR code itself never changes (see encodeQrPayload above).
export async function createSession(courseId: string, lecturerId: string): Promise<AttendanceSession> {
  const sessions = await listSessions();
  const now = Date.now();
  const session: AttendanceSession = {
    id: createId('session'),
    courseId,
    lecturerId,
    createdAt: now,
    expiresAt: now + SESSION_LIFETIME_MS,
    closedAt: null,
  };
  await setJSON(StorageKeys.sessions, [...sessions, session]);
  return session;
}

// Called when a lecturer taps "End Session" early (before the 30 minutes are up).
export async function closeSession(sessionId: string): Promise<void> {
  const sessions = await listSessions();
  const next = sessions.map((session) =>
    session.id === sessionId ? { ...session, closedAt: Date.now() } : session,
  );
  await setJSON(StorageKeys.sessions, next);
}

export async function findSession(sessionId: string): Promise<AttendanceSession | undefined> {
  const sessions = await listSessions();
  return sessions.find((session) => session.id === sessionId);
}

// Used by the lecturer's Session screen: if they navigate away and come
// back (or pick the same course again), this finds the still-running
// session instead of making them start a brand new one.
export async function getActiveSessionForCourse(courseId: string): Promise<AttendanceSession | undefined> {
  const sessions = await listSessions();
  const now = Date.now();
  return sessions
    .filter((session) => session.courseId === courseId && !session.closedAt && session.expiresAt > now)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
}

// Every session ever held for a course (live, closed, or expired),
// earliest first — this is what turns into the "Week 1, Week 2, …" rows on
// the attendance register (see screens/attendance-register-screen.tsx).
export async function listSessionsForCourse(courseId: string): Promise<AttendanceSession[]> {
  const sessions = await listSessions();
  return sessions
    .filter((session) => session.courseId === courseId)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export type ScanCourseResult =
  | { ok: true; session: AttendanceSession }
  | { ok: false; reason: 'no-active-session' };

// Step 1 of the student's scan flow: the course QR they just scanned is
// fixed and always the same, so this just checks whether a lecturer
// currently has an active (not closed, not past its 30-minute window)
// session open for that course.
export async function validateCourseScan(courseId: string): Promise<ScanCourseResult> {
  const session = await getActiveSessionForCourse(courseId);
  if (!session) return { ok: false, reason: 'no-active-session' };
  return { ok: true, session };
}

export type RecordAttendanceResult =
  | { ok: true; record: AttendanceRecord }
  | { ok: false; reason: 'already-marked' | 'session-inactive' };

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
    return { ok: false, reason: 'session-inactive' };
  }

  const records = await listRecords();
  // Stop the same student from being recorded twice in one session.
  const alreadyMarked = records.some(
    (record) => record.sessionId === session.id && record.studentId === studentId,
  );
  if (alreadyMarked) return { ok: false, reason: 'already-marked' };

  const record: AttendanceRecord = {
    id: createId('record'),
    sessionId: session.id,
    courseId: session.courseId,
    studentId,
    scannedByAccountId,
    verificationMethod,
    status: 'present',
    scannedAt: Date.now(),
  };
  await setJSON(StorageKeys.records, [...records, record]);
  return { ok: true, record };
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

  const alreadyHasRecord = new Set(existingRecords.map((record) => record.studentId));
  const missing = roster.filter((student) => !alreadyHasRecord.has(student.studentId));
  if (missing.length === 0) return;

  const allRecords = await listRecords();
  const now = Date.now();
  const absentRecords: AttendanceRecord[] = missing.map((student) => ({
    id: createId('record'),
    sessionId: session.id,
    courseId: session.courseId,
    studentId: student.studentId,
    scannedByAccountId: null,
    verificationMethod: null,
    status: 'absent',
    scannedAt: now,
  }));
  await setJSON(StorageKeys.records, [...allRecords, ...absentRecords]);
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
  const records = await listRecords();
  const index = records.findIndex(
    (record) => record.sessionId === session.id && record.studentId === studentId,
  );
  const now = Date.now();

  // Marking present this way means a lecturer granted it, not a real scan —
  // record that explicitly rather than pretending the student scanned in.
  const verificationMethod = status === 'present' ? 'lecturer-override' : null;

  if (index === -1) {
    // Shouldn't normally happen (markAbsentForSession covers the whole
    // roster), but handle it defensively in case this is called for a
    // student who somehow has no record yet for this session.
    const record: AttendanceRecord = {
      id: createId('record'),
      sessionId: session.id,
      courseId: session.courseId,
      studentId,
      scannedByAccountId: null,
      verificationMethod,
      status,
      scannedAt: now,
      overriddenByLecturerId: lecturerId,
      overriddenAt: now,
    };
    await setJSON(StorageKeys.records, [...records, record]);
    return record;
  }

  const updated: AttendanceRecord = {
    ...records[index],
    status,
    verificationMethod,
    overriddenByLecturerId: lecturerId,
    overriddenAt: now,
  };
  const next = [...records];
  next[index] = updated;
  await setJSON(StorageKeys.records, next);
  return updated;
}

// Used by the lecturer's Session screen to show the live "who's checked
// in"/"who's absent" lists.
export async function listRecordsForSession(sessionId: string): Promise<AttendanceRecord[]> {
  const records = await listRecords();
  return records.filter((record) => record.sessionId === sessionId);
}

// Not used yet in a screen, but available for a future "my attendance history" view.
export async function listRecordsForStudent(studentId: string): Promise<AttendanceRecord[]> {
  const records = await listRecords();
  return records.filter((record) => record.studentId === studentId);
}
