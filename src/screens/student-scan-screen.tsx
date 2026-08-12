// The student's attendance flow, shown under the "Scan" tab. Two scans
// plus a location check:
//   1. Scan the course's QR code (fixed and permanent for that course —
//      see attendance-repository.ts) — this only succeeds while a
//      lecturer currently has a session open for it.
//   2. Scan a student ID QR code — this can be the logged-in student's own
//      ID, or a friend's ID card if a student without a phone is borrowing
//      someone else's — whichever ID gets scanned here is who the
//      attendance is recorded for, not necessarily the account logged in.
//   3. Confirm the device is physically at the attendance location (see
//      constants/location.ts) — if it isn't, attendance is never recorded,
//      no matter how valid both QR codes were.
//
// `step` below is a state machine: exactly one of these shapes at a time,
// and the JSX further down renders different UI for each one.

import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  AttendanceRosterList,
  AttendanceRosterRow,
} from "@/components/attendance-roster-list";
import { PrimaryButton } from "@/components/primary-button";
import { QrScanner } from "@/components/qr-scanner";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, Spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import {
  decodeQrPayload,
  findRecordForStudentAccount,
  getLatestSessionForCourse,
  getLatestSessionForDepartment,
  listRecordsForSession,
  recordAttendance,
  validateCourseScan,
  validateDepartmentScan,
} from "@/data/attendance-repository";
import { findCourse } from "@/data/courses-repository";
import { findDepartment } from "@/data/departments-repository";
import { formatDateTime } from "@/data/format-date";
import { checkAttendanceLocation } from "@/data/location-check";
import {
  findStudentByStudentId,
  listStudentsForDepartmentLevel,
} from "@/data/users-repository";
import { registerUssdSession, submitUssdAttendance } from "@/data/ussd-service";
import { AttendanceSession, Course } from "@/types/models";

type Step =
  | { kind: "scan-course" } // step 1: waiting to scan the lecturer's course QR
  | { kind: "scan-student"; session: AttendanceSession; course?: Course } // step 2: waiting to scan an ID QR
  | { kind: "checking-location"; course?: Course } // step 3: confirming the device is on-site
  | {
      kind: "success";
      course?: Course;
      departmentName?: string;
      verifiedName: string;
      method: "self" | "proxy-device";
      scannedAt: number;
    }
  | { kind: "error"; message: string };

export default function StudentScanScreen() {
  const { user } = useAuth();
  const [step, setStep] = useState<Step>({ kind: "scan-course" });
  const [rosterRows, setRosterRows] = useState<AttendanceRosterRow[]>([]);
  const [ussdCode, setUssdCode] = useState<string | null>(null);
  const [ussdDialString, setUssdDialString] = useState<string | null>(null);
  const [ussdMessage, setUssdMessage] = useState<string | null>(null);
  // Bumping this forces the QrScanner component to remount (see its `key`
  // prop below), which resets its internal "already scanned once" lock so
  // the camera can scan again for the next attempt.
  const [scanKey, setScanKey] = useState(0);

  if (!user || user.role !== "student") return null;
  const currentUser = user; // narrowed to StudentAccount from here on, used inside the closures below

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const students = await listStudentsForDepartmentLevel(
          user.departmentId,
          user.level,
        );
        if (!isMounted) return;
        setRosterRows(
          students.map((student) => ({
            studentId: student.studentId,
            name: student.fullName,
            status: "pending",
          })),
        );
      } catch (err) {
        console.warn("Failed to load class roster:", err);
        if (isMounted) setRosterRows([]);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [user]);

  useEffect(() => {
    if (step.kind !== "scan-student" || !step.session) return;
    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        await refreshRosterForSession(step.session, step.course);
      } catch {
        // ignore poll errors and keep the existing roster visible
      }
      if (cancelled) return;
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [step]);

  async function refreshRosterForSession(
    session: AttendanceSession,
    course?: Course,
  ) {
    try {
      const roster = await listStudentsForDepartmentLevel(
        course?.departmentId ?? currentUser.departmentId,
        course?.level ?? currentUser.level,
      );
      const records = await listRecordsForSession(session.id);
      const statusByStudentId = new Map(
        records.map((record) => [record.studentId, record.status]),
      );
      setRosterRows(
        roster.map((student) => ({
          studentId: student.studentId,
          name: student.fullName,
          status:
            (statusByStudentId.get(student.studentId) as
              | "present"
              | "absent"
              | undefined) ?? "pending",
        })),
      );
    } catch (err) {
      console.warn("Failed to refresh class roster:", err);
    }
  }

  // Goes back to step 1 — used by both the "Scan Another" and "Try Again" buttons.
  function reset() {
    setScanKey((key) => key + 1);
    setStep({ kind: "scan-course" });
    setUssdCode(null);
    setUssdDialString(null);
    setUssdMessage(null);
  }

  async function handleCreateUssdCode(
    session: AttendanceSession,
    course?: Course,
  ) {
    try {
      const result = await registerUssdSession({
        sessionId: session.id,
        courseId: course?.id ?? session.courseId,
        lecturerId: session.lecturerId,
        expiresAt: session.expiresAt,
      });
      setUssdCode(result.code);
      setUssdDialString(result.dialString);
      setUssdMessage(result.instructions);
    } catch (err) {
      console.warn("Failed to create USSD code:", err);
      setUssdMessage("We could not create a USSD code right now.");
    }
  }

  async function handleUssdAttendance(session: AttendanceSession) {
    if (!ussdCode) return;
    try {
      const result = await submitUssdAttendance({
        code: ussdCode,
        sessionId: session.id,
        studentId: currentUser.studentId,
      });
      if (!result.ok) {
        setUssdMessage(
          result.reason || "USSD attendance could not be recorded.",
        );
        return;
      }

      const recordResult = await recordAttendance(
        session,
        currentUser.studentId,
        currentUser.id,
        "ussd",
      );
      if (!recordResult.ok) {
        setUssdMessage(
          recordResult.reason === "already-marked"
            ? "Attendance was already recorded for this session."
            : "The session is no longer active.",
        );
        return;
      }

      await refreshRosterForSession(session);
      setUssdMessage("USSD attendance recorded successfully.");
    } catch (err) {
      console.warn("Failed to submit USSD attendance:", err);
      setUssdMessage("USSD attendance could not be recorded.");
    }
  }

  // Explains *why* there's no active session instead of a generic message:
  // if the most recent session for this course/department already closed,
  // tell the student their own status for it (most usefully, that they were
  // auto-marked absent) rather than leaving them guessing.
  async function describeNoActiveSession(
    payload: { kind: "course"; courseId: string } | { kind: "department"; departmentId: string },
  ): Promise<string> {
    try {
      const latestSession =
        payload.kind === "course"
          ? await getLatestSessionForCourse(payload.courseId)
          : await getLatestSessionForDepartment(payload.departmentId);

      const hasEnded =
        latestSession &&
        (latestSession.closedAt || latestSession.expiresAt <= Date.now());

      if (latestSession && hasEnded) {
        const record = await findRecordForStudentAccount(
          latestSession.id,
          currentUser.id,
        );
        if (record?.status === "absent") {
          return "The attendance window for that class has closed. You were marked ABSENT because you didn't check in on time.";
        }
        if (record?.status === "present") {
          return "The attendance window for that class has already closed, but you're marked present for it — no action needed.";
        }
        return "The attendance window for that class has already closed.";
      }
    } catch (err) {
      console.warn("Failed to look up latest session status:", err);
    }
    return "No attendance session is open for this course or department right now. Ask your lecturer to start one.";
  }

  // Called with whatever text the camera scanned in step 1. The course QR
  // is fixed and always the same, so this just checks whether a lecturer
  // currently has a session open for it.
  async function handleCourseScan(data: string) {
    const payload = decodeQrPayload(data);
    if (
      !payload ||
      (payload.kind !== "course" && payload.kind !== "department")
    ) {
      setStep({
        kind: "error",
        message: `The scanned code was not recognized as an attendance QR. Raw value: ${data}`,
      });
      return;
    }

    const result =
      payload.kind === "course"
        ? await validateCourseScan(payload.courseId)
        : await validateDepartmentScan(payload.departmentId);

    if (!result.ok) {
      setStep({
        kind: "error",
        message: await describeNoActiveSession(payload),
      });
      return;
    }

    const course = await findCourse(result.session.courseId);
    await refreshRosterForSession(result.session, course);
    await handleCreateUssdCode(result.session, course);
    setScanKey((key) => key + 1);
    setStep({ kind: "scan-student", session: result.session, course });
  }

  // Called with whatever text the camera scanned in step 2.
  async function handleStudentScan(
    data: string,
    session: AttendanceSession,
    course?: Course,
  ) {
    const payload = decodeQrPayload(data);
    if (!payload || payload.kind !== "student-id") {
      setStep({
        kind: "error",
        message: `The scanned code was not recognized as a student ID QR. Raw value: ${data}`,
      });
      return;
    }
    const student = await findStudentByStudentId(payload.studentId);
    if (!student) {
      setStep({ kind: "error", message: "No student found for that ID card." });
      return;
    }

    // Both QR codes checked out — now confirm the device is actually at
    // the attendance location before this counts as present.
    setStep({ kind: "checking-location", course });
    const locationResult = await checkAttendanceLocation();
    if (!locationResult.ok) {
      const message =
        locationResult.reason === "permission-denied"
          ? "Location access is needed to confirm attendance. Please allow location permission and try again."
          : locationResult.reason === "services-disabled"
            ? "Turn on device location services before trying to mark attendance."
            : locationResult.reason === "mocked"
              ? "A mock or spoofed location was detected. Disable any mock GPS app, emulator, VPN/proxy, or similar tool and try again."
              : locationResult.reason === "low-accuracy"
                ? "We could not verify a precise enough GPS signal. Move outdoors and try again."
                : locationResult.reason === "unstable"
                  ? "Your location changed too much while we were verifying it. Please try again from the same spot."
                  : `You need to be at the attendance location to check in${
                      locationResult.distanceMeters
                        ? ` (about ${Math.round(locationResult.distanceMeters)}m away right now)`
                        : ""
                    }.`;
      setStep({ kind: "error", message });
      return;
    }

    // This is the "friend's phone" logic: if the scanned ID belongs to
    // whoever's logged in on this phone, it's a normal self check-in.
    // If it belongs to someone else, this phone is just being used as a
    // scanner for a friend without one — still valid, just tagged differently.
    const method = student.id === currentUser.id ? "self" : "proxy-device";
    const result = await recordAttendance(
      session,
      payload.studentId,
      currentUser.id,
      method,
    );
    if (!result.ok) {
      const message =
        result.reason === "already-marked"
          ? "Attendance was already marked for this student in this session."
          : "This session is no longer active.";
      setStep({ kind: "error", message });
      return;
    }
    await refreshRosterForSession(session, course);
    const department = course
      ? await findDepartment(course.departmentId)
      : undefined;
    setStep({
      kind: "success",
      course,
      departmentName: department?.name,
      verifiedName: student.fullName,
      method,
      scannedAt: result.record.scannedAt,
    });
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.container}>
          <ThemedText type="title" style={styles.title}>
            Scan Attendance
          </ThemedText>

          {step.kind === "scan-course" && (
            <>
              <ThemedText themeColor="textSecondary">
                Step 1 of 2 — scan the course QR code shown by your lecturer.
              </ThemedText>
              <AttendanceRosterList
                title="Class roster"
                subtitle="See who is present or still pending for the active session."
                rows={rosterRows}
              />
              <QrScanner
                key={scanKey}
                resetKey={scanKey}
                onScanned={handleCourseScan}
              />
            </>
          )}

          {step.kind === "scan-student" && (
            <>
              <ThemedText themeColor="textSecondary">
                Step 2 of 2 — now scan the student ID QR code (your own, or the
                ID card of whoever is checking in) to confirm identity.
              </ThemedText>
              {step.course && (
                <ThemedView type="backgroundElement" style={styles.infoCard}>
                  <ThemedText type="smallBold">{step.course.code}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {step.course.title}
                  </ThemedText>
                </ThemedView>
              )}
              <AttendanceRosterList
                title="Attendance list"
                subtitle="Your lecturer controls who is marked present or absent."
                rows={rosterRows}
              />
              {ussdDialString && (
                <ThemedView type="backgroundElement" style={styles.infoCard}>
                  <ThemedText type="smallBold">USSD fallback</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Dial {ussdDialString} from a basic phone to mark attendance
                    if QR is not available.
                  </ThemedText>
                  {ussdMessage ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {ussdMessage}
                    </ThemedText>
                  ) : null}
                  <PrimaryButton
                    label="Mark me present with USSD"
                    onPress={() => handleUssdAttendance(step.session)}
                    style={styles.actionButton}
                  />
                </ThemedView>
              )}
              <QrScanner
                key={scanKey}
                resetKey={scanKey}
                onScanned={(data) =>
                  handleStudentScan(data, step.session, step.course)
                }
              />
            </>
          )}

          {step.kind === "checking-location" && (
            <ThemedView type="backgroundElement" style={styles.resultCard}>
              <ActivityIndicator />
              <ThemedText type="small" themeColor="textSecondary">
                Confirming you&apos;re at the attendance location…
              </ThemedText>
            </ThemedView>
          )}

          {step.kind === "success" && (
            <ThemedView type="backgroundElement" style={styles.resultCard}>
              <ThemedText type="subtitle" themeColor="success">
                Attendance marked
              </ThemedText>
              <ThemedText type="smallBold">{step.course?.code}</ThemedText>
              <ThemedText themeColor="textSecondary">
                {step.course?.title}
              </ThemedText>
              {step.departmentName ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {step.departmentName}
                </ThemedText>
              ) : null}
              <ThemedText type="small" style={styles.verifiedLine}>
                Verified: {step.verifiedName}
                {step.method === "proxy-device"
                  ? " (checked in via another device)"
                  : ""}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {formatDateTime(step.scannedAt)}
              </ThemedText>
              <AttendanceRosterList
                title="Attendance list"
                subtitle="The latest attendance status for your class."
                rows={rosterRows}
              />
              {ussdDialString ? (
                <ThemedView type="backgroundElement" style={styles.infoCard}>
                  <ThemedText type="smallBold">USSD fallback</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {ussdDialString}
                  </ThemedText>
                  {ussdMessage ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {ussdMessage}
                    </ThemedText>
                  ) : null}
                </ThemedView>
              ) : null}
              <PrimaryButton
                label="Scan Another"
                onPress={reset}
                style={styles.actionButton}
              />
            </ThemedView>
          )}

          {step.kind === "error" && (
            <ThemedView type="backgroundElement" style={styles.resultCard}>
              <ThemedText type="subtitle" themeColor="danger">
                Couldn&apos;t confirm attendance
              </ThemedText>
              <ThemedText themeColor="textSecondary">{step.message}</ThemedText>
              <AttendanceRosterList
                title="Attendance list"
                subtitle="The class roster is shown here while the session is active."
                rows={rosterRows}
              />
              <PrimaryButton
                label="Try Again"
                onPress={reset}
                style={styles.actionButton}
              />
            </ThemedView>
          )}
        </ThemedView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: "center",
  },
  container: {
    width: "100%",
    maxWidth: MaxContentWidth,
    padding: Spacing.four,
    gap: Spacing.three,
    alignItems: "center",
  },
  title: {
    fontSize: 32,
    lineHeight: 38,
    alignSelf: "flex-start",
  },
  infoCard: {
    alignSelf: "stretch",
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.half,
  },
  resultCard: {
    alignSelf: "stretch",
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.one,
    alignItems: "flex-start",
  },
  verifiedLine: {
    marginTop: Spacing.one,
  },
  actionButton: {
    marginTop: Spacing.two,
    alignSelf: "stretch",
  },
});
