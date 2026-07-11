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

import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { QrScanner } from '@/components/qr-scanner';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import {
  decodeQrPayload,
  recordAttendance,
  validateCourseScan,
} from '@/data/attendance-repository';
import { findCourse } from '@/data/courses-repository';
import { findDepartment } from '@/data/departments-repository';
import { formatDateTime } from '@/data/format-date';
import { checkAttendanceLocation } from '@/data/location-check';
import { findStudentByStudentId } from '@/data/users-repository';
import { AttendanceSession, Course } from '@/types/models';

type Step =
  | { kind: 'scan-course' } // step 1: waiting to scan the lecturer's course QR
  | { kind: 'scan-student'; session: AttendanceSession; course?: Course } // step 2: waiting to scan an ID QR
  | { kind: 'checking-location'; course?: Course } // step 3: confirming the device is on-site
  | {
      kind: 'success';
      course?: Course;
      departmentName?: string;
      verifiedName: string;
      method: 'self' | 'proxy-device';
      scannedAt: number;
    }
  | { kind: 'error'; message: string };

export default function StudentScanScreen() {
  const { user } = useAuth();
  const [step, setStep] = useState<Step>({ kind: 'scan-course' });
  // Bumping this forces the QrScanner component to remount (see its `key`
  // prop below), which resets its internal "already scanned once" lock so
  // the camera can scan again for the next attempt.
  const [scanKey, setScanKey] = useState(0);

  if (!user || user.role !== 'student') return null;
  const currentUser = user; // narrowed to StudentAccount from here on, used inside the closures below

  // Goes back to step 1 — used by both the "Scan Another" and "Try Again" buttons.
  function reset() {
    setScanKey((key) => key + 1);
    setStep({ kind: 'scan-course' });
  }

  // Called with whatever text the camera scanned in step 1. The course QR
  // is fixed and always the same, so this just checks whether a lecturer
  // currently has a session open for it.
  async function handleCourseScan(data: string) {
    const payload = decodeQrPayload(data);
    if (!payload || payload.kind !== 'course') {
      setStep({ kind: 'error', message: 'That QR code is not a course attendance code.' });
      return;
    }
    const result = await validateCourseScan(payload.courseId);
    if (!result.ok) {
      setStep({
        kind: 'error',
        message: 'No attendance session is open for this course right now. Ask your lecturer to start one.',
      });
      return;
    }
    // Valid, currently-open session — move on to step 2, remembering which session/course it was.
    const course = await findCourse(result.session.courseId);
    setStep({ kind: 'scan-student', session: result.session, course });
  }

  // Called with whatever text the camera scanned in step 2.
  async function handleStudentScan(data: string, session: AttendanceSession, course?: Course) {
    const payload = decodeQrPayload(data);
    if (!payload || payload.kind !== 'student-id') {
      setStep({ kind: 'error', message: 'That QR code is not a student ID code.' });
      return;
    }
    const student = await findStudentByStudentId(payload.studentId);
    if (!student) {
      setStep({ kind: 'error', message: 'No student found for that ID card.' });
      return;
    }

    // Both QR codes checked out — now confirm the device is actually at
    // the attendance location before this counts as present.
    setStep({ kind: 'checking-location', course });
    const locationResult = await checkAttendanceLocation();
    if (!locationResult.ok) {
      const message =
        locationResult.reason === 'permission-denied'
          ? 'Location access is needed to confirm attendance. Please allow location permission and try again.'
          : `You need to be at the attendance location to check in${
              locationResult.distanceMeters ? ` (about ${Math.round(locationResult.distanceMeters)}m away right now)` : ''
            }.`;
      setStep({ kind: 'error', message });
      return;
    }

    // This is the "friend's phone" logic: if the scanned ID belongs to
    // whoever's logged in on this phone, it's a normal self check-in.
    // If it belongs to someone else, this phone is just being used as a
    // scanner for a friend without one — still valid, just tagged differently.
    const method = student.id === currentUser.id ? 'self' : 'proxy-device';
    const result = await recordAttendance(session, payload.studentId, currentUser.id, method);
    if (!result.ok) {
      const message =
        result.reason === 'already-marked'
          ? 'Attendance was already marked for this student in this session.'
          : 'This session is no longer active.';
      setStep({ kind: 'error', message });
      return;
    }
    const department = course ? await findDepartment(course.departmentId) : undefined;
    setStep({
      kind: 'success',
      course,
      departmentName: department?.name,
      verifiedName: student.fullName,
      method,
      scannedAt: result.record.scannedAt,
    });
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.container}>
          <ThemedText type="title" style={styles.title}>
            Scan Attendance
          </ThemedText>

          {step.kind === 'scan-course' && (
            <>
              <ThemedText themeColor="textSecondary">
                Step 1 of 2 — scan the course QR code shown by your lecturer.
              </ThemedText>
              <QrScanner key={scanKey} onScanned={handleCourseScan} />
            </>
          )}

          {step.kind === 'scan-student' && (
            <>
              <ThemedText themeColor="textSecondary">
                Step 2 of 2 — now scan the student ID QR code (your own, or the ID card of whoever is
                checking in) to confirm identity.
              </ThemedText>
              {step.course && (
                <ThemedView type="backgroundElement" style={styles.infoCard}>
                  <ThemedText type="smallBold">{step.course.code}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {step.course.title}
                  </ThemedText>
                </ThemedView>
              )}
              <QrScanner
                key={scanKey}
                onScanned={(data) => handleStudentScan(data, step.session, step.course)}
              />
            </>
          )}

          {step.kind === 'checking-location' && (
            <ThemedView type="backgroundElement" style={styles.resultCard}>
              <ActivityIndicator />
              <ThemedText type="small" themeColor="textSecondary">
                Confirming you&apos;re at the attendance location…
              </ThemedText>
            </ThemedView>
          )}

          {step.kind === 'success' && (
            <ThemedView type="backgroundElement" style={styles.resultCard}>
              <ThemedText type="subtitle" themeColor="success">
                Attendance marked
              </ThemedText>
              <ThemedText type="smallBold">{step.course?.code}</ThemedText>
              <ThemedText themeColor="textSecondary">{step.course?.title}</ThemedText>
              {step.departmentName ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {step.departmentName}
                </ThemedText>
              ) : null}
              <ThemedText type="small" style={styles.verifiedLine}>
                Verified: {step.verifiedName}
                {step.method === 'proxy-device' ? ' (checked in via another device)' : ''}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {formatDateTime(step.scannedAt)}
              </ThemedText>
              <PrimaryButton label="Scan Another" onPress={reset} style={styles.actionButton} />
            </ThemedView>
          )}

          {step.kind === 'error' && (
            <ThemedView type="backgroundElement" style={styles.resultCard}>
              <ThemedText type="subtitle" themeColor="danger">
                Couldn&apos;t confirm attendance
              </ThemedText>
              <ThemedText themeColor="textSecondary">{step.message}</ThemedText>
              <PrimaryButton label="Try Again" onPress={reset} style={styles.actionButton} />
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
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    padding: Spacing.four,
    gap: Spacing.three,
    alignItems: 'center',
  },
  title: {
    fontSize: 32,
    lineHeight: 38,
    alignSelf: 'flex-start',
  },
  infoCard: {
    alignSelf: 'stretch',
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.half,
  },
  resultCard: {
    alignSelf: 'stretch',
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.one,
    alignItems: 'flex-start',
  },
  verifiedLine: {
    marginTop: Spacing.one,
  },
  actionButton: {
    marginTop: Spacing.two,
    alignSelf: 'stretch',
  },
});
