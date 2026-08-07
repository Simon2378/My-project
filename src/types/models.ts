// All the shapes of data used across the app.
// Nothing here talks to storage or the UI — it's just TypeScript types
// so every file agrees on what a "Course" or "Account" looks like.

export type Role = "student" | "lecturer";

// University levels start at 200 (not 100) per how the school numbers them.
export type Level = "200" | "300" | "400";

export const LEVELS: Level[] = ["200", "300", "400"];

export type Department = {
  id: string;
  name: string;
  code: string; // e.g. "CSC"
};

export type Course = {
  id: string;
  code: string; // e.g. "CSC301"
  title: string;
  departmentId: string; // which Department this course belongs to
  level: Level; // which level takes this course
};

// Some programs have Saturday classes, per the real timetables.
export type DayOfWeek =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday";

// One row in the timetable: "this course happens on this day, at this time, in this room".
export type TimetableEntry = {
  id: string;
  courseId: string;
  day: DayOfWeek;
  startTime: string; // "08:00" style 24h time, kept as plain text for simplicity
  endTime: string;
  venue: string;
  lecturer?: string; // who teaches this slot, shown alongside the course on Home/Timetable
};

// Fields every account has, regardless of role.
export type BaseAccount = {
  id: string;
  role: Role;
  fullName: string;
  email: string;
  password: string;
  departmentId: string;
  address: string;
  profileImageUri?: string; // local device photo URI, set from the profile screen
  createdAt: number;
};

// A student account adds their matric/student ID (the thing encoded in their QR code)
// and their level, on top of everything in BaseAccount.
export type StudentAccount = BaseAccount & {
  role: "student";
  studentId: string;
  level: Level;
};

// A lecturer account adds a staff ID instead of a student ID/level.
export type LecturerAccount = BaseAccount & {
  role: "lecturer";
  staffId: string;
};

// An Account is always one or the other — TypeScript will force you to check
// `account.role` before you're allowed to read `studentId` or `staffId`.
export type Account = StudentAccount | LecturerAccount;

// Created when a lecturer taps "Start Session" — this is what opens the
// 30-minute attendance window for a course. The QR code students scan is
// fixed per course (just the courseId, see encodeQrPayload in
// attendance-repository.ts) rather than tied to this specific session, so
// scanning it only succeeds while a session like this is active for that course.
export type AttendanceSession = {
  id: string;
  courseId: string;
  lecturerId: string;
  createdAt: number;
  expiresAt: number; // session auto-expires after a few minutes
  closedAt: number | null; // set when the lecturer manually ends the session
};

// 'self' = the student scanned their own ID QR.
// 'proxy-device' = someone else's phone was used to scan a friend's ID QR
// (the "no phone" case) — still valid, just recorded differently.
// 'lecturer-override' = nobody scanned anything; a lecturer manually
// changed this record afterward (e.g. a justified absence).
export type VerificationMethod =
  | "self"
  | "proxy-device"
  | "lecturer-override"
  | "ussd";

// 'present' = the student actually scanned in (or was manually excused by
// the lecturer). 'absent' = the session's 30-minute window closed and this
// student (who belongs to the course's department + level) never scanned —
// auto-recorded, not scanned by anyone.
export type AttendanceStatus = "present" | "absent";

// One row per student for a given session — either they checked in, they
// were auto-marked absent when the session closed, or a lecturer manually
// corrected either of those afterward.
export type AttendanceRecord = {
  id: string;
  sessionId: string;
  courseId: string;
  studentId: string; // whose attendance this is (from the scanned ID QR, not necessarily the logged-in account)
  scannedByAccountId: string | null; // which account's phone did the scanning; null for auto-marked/overridden absences
  verificationMethod: VerificationMethod | null; // null for auto-marked absences
  status: AttendanceStatus;
  scannedAt: number; // for absences, this is when it was auto-marked, not an actual scan
  overriddenByLecturerId?: string; // set if a lecturer manually changed this record's status
  overriddenAt?: number;
};
