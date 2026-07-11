// The lecturer's side of attendance, shown under the "Session" tab.
// Flow: pick a course -> its QR code appears immediately (it's fixed and
// permanent per course — see encodeQrPayload in attendance-repository.ts —
// so it can be printed or left displayed even before class starts; a
// student scanning it just gets told no session is open yet) -> tap
// "Start Session" to actually open the 30-minute attendance window (with a
// live countdown) -> the "checked in" list below updates automatically
// every 2.5s -> once the countdown hits zero (or the lecturer taps End
// Session early), the session is finalized: every student in the course's
// department + level who never scanned gets auto-marked absent, and the
// screen switches to a Present/Absent summary, still with the same QR
// above it ready for next time.
//
// Once finalized, tapping a name lets the lecturer flip it between
// present/absent — e.g. a student was actually there but their phone
// failed to scan, or had a valid justification for missing class. This is
// the only way a record changes after the 30-minute window closes:
// students can no longer scan their way in at that point no matter what.

import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { File, Paths } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { QrCode, QrCodeHandle } from '@/components/qr-code';
import { SelectField } from '@/components/select-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import {
  closeSession,
  createSession,
  encodeQrPayload,
  getActiveSessionForCourse,
  listRecordsForSession,
  markAbsentForSession,
  setAttendanceStatus,
} from '@/data/attendance-repository';
import { listCoursesForDepartment } from '@/data/courses-repository';
import { findDepartment } from '@/data/departments-repository';
import { formatDateTime } from '@/data/format-date';
import { findStudentByStudentId } from '@/data/users-repository';
import { AttendanceSession, AttendanceStatus, Course } from '@/types/models';

type AttendanceEntry = { studentId: string; name: string; status: AttendanceStatus; scannedAt: number };

// Turns milliseconds into a "4:59" style countdown string.
function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function LecturerSessionScreen() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [entries, setEntries] = useState<AttendanceEntry[]>([]);
  const [departmentName, setDepartmentName] = useState('');
  // Guards against running the auto-finalize (mark absentees + close)
  // more than once for the same session as the countdown re-renders every second.
  const finalizedSessionIdRef = useRef<string | null>(null);
  // Lets handleSaveQr reach into the rendered QR code to grab its image data.
  const qrRef = useRef<QrCodeHandle>(null);

  const selectedCourse = courses.find((course) => course.id === courseId);
  const presentEntries = entries.filter((entry) => entry.status === 'present');
  const absentEntries = entries.filter((entry) => entry.status === 'absent');

  // Load every course in the lecturer's department (any level) for the picker.
  useEffect(() => {
    if (!user) return;
    listCoursesForDepartment(user.departmentId).then(setCourses);
  }, [user]);

  // Resolve the department name for whichever course is currently picked,
  // so the card can show it alongside the course code.
  useEffect(() => {
    if (!selectedCourse) {
      setDepartmentName('');
      return;
    }
    findDepartment(selectedCourse.departmentId).then((department) => setDepartmentName(department?.name ?? ''));
  }, [selectedCourse]);

  // Whenever a different course is picked, check whether it already has a
  // session running (e.g. the lecturer navigated away and came back)
  // instead of always starting fresh.
  useEffect(() => {
    if (!courseId) {
      setSession(null);
      return;
    }
    finalizedSessionIdRef.current = null;
    getActiveSessionForCourse(courseId).then((found) => setSession(found ?? null));
  }, [courseId]);

  // While a session is active, tick the countdown down once per second.
  useEffect(() => {
    if (!session) return;
    const tick = () => setRemainingMs(session.expiresAt - Date.now());
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [session]);

  // Pulls the latest attendance records and resolves each studentId to a
  // display name. Called by the polling interval below, and again right
  // after an edit so the lecturer sees the change immediately.
  async function refreshEntries() {
    if (!session) return;
    const records = await listRecordsForSession(session.id);
    const resolved = await Promise.all(
      records.map(async (record) => {
        const student = await findStudentByStudentId(record.studentId);
        return {
          studentId: record.studentId,
          name: student?.fullName ?? record.studentId,
          status: record.status,
          scannedAt: record.scannedAt,
        };
      }),
    );
    setEntries(resolved);
  }

  // Poll for attendance records every 2.5s while a session is showing.
  useEffect(() => {
    if (!session) {
      setEntries([]);
      return;
    }
    let cancelled = false;
    async function poll() {
      if (cancelled) return;
      await refreshEntries();
    }
    poll();
    const interval = setInterval(poll, 2500);
    return () => {
      cancelled = true; // avoids setting state after this effect has been cleaned up
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Auto-finalize the moment the 30-minute window runs out: mark every
  // no-show as absent, then close the session so late scans get rejected.
  useEffect(() => {
    if (!session || !selectedCourse || session.closedAt) return;
    if (remainingMs > 0) return;
    if (finalizedSessionIdRef.current === session.id) return;
    finalizedSessionIdRef.current = session.id;

    (async () => {
      await markAbsentForSession(session, selectedCourse.departmentId, selectedCourse.level);
      await closeSession(session.id);
      setSession((current) => (current && current.id === session.id ? { ...current, closedAt: Date.now() } : current));
    })();
  }, [session, remainingMs, selectedCourse]);

  if (!user || user.role !== 'lecturer') return null;

  const isFinalized = !!session?.closedAt;

  async function handleStart() {
    if (!user || !courseId) return;
    finalizedSessionIdRef.current = null;
    const newSession = await createSession(courseId, user.id);
    setSession(newSession);
  }

  // Saves the currently-shown QR code as an image in the phone's Photos
  // app, so it can be printed or shared. Native only — expo-media-library
  // has no web support, so the web build shows a "right-click to save"
  // hint instead (see the JSX below).
  function handleSaveQr() {
    if (!selectedCourse) return;
    qrRef.current?.toDataURL(async (base64) => {
      try {
        const permission = await requestPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Permission needed', 'Allow photo library access to save the QR code.');
          return;
        }
        const file = new File(Paths.cache, `${selectedCourse.code}-qr.png`);
        file.write(base64, { encoding: 'base64' });
        await Asset.create(file.uri);
        Alert.alert('Saved', `${selectedCourse.code}'s QR code was saved to your Photos.`);
      } catch (err) {
        Alert.alert('Could not save', err instanceof Error ? err.message : 'Something went wrong.');
      }
    });
  }

  // Ending early still goes through the same finalize step as running out
  // the clock — whoever hasn't scanned yet gets marked absent right away.
  async function handleEnd() {
    if (!session || !selectedCourse) return;
    finalizedSessionIdRef.current = session.id;
    await markAbsentForSession(session, selectedCourse.departmentId, selectedCourse.level);
    await closeSession(session.id);
    setSession((current) => (current ? { ...current, closedAt: Date.now() } : current));
  }

  // Tapping a name on the finalized summary asks for confirmation, then
  // flips that student's status — this is how a justified absence gets corrected.
  function handleEditEntry(entry: AttendanceEntry) {
    if (!user || !session) return;
    const nextStatus: AttendanceStatus = entry.status === 'present' ? 'absent' : 'present';
    Alert.alert(
      `Mark ${entry.name} as ${nextStatus === 'present' ? 'Present' : 'Absent'}?`,
      nextStatus === 'present'
        ? 'Use this if the student had a valid justification for missing the scan.'
        : 'This removes their attendance for this session.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            await setAttendanceStatus(session, entry.studentId, nextStatus, user.id);
            await refreshEntries();
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.container}>
          <ThemedText type="title" style={styles.title}>
            Attendance Session
          </ThemedText>

          <SelectField
            label="Course"
            value={courseId}
            onChange={setCourseId}
            options={courses.map((course) => ({
              label: `${course.code} — ${course.title} (${course.level} Level)`,
              value: course.id,
            }))}
          />

          {selectedCourse && (
            <ThemedView type="backgroundElement" style={styles.sessionCard}>
              <ThemedText type="smallBold">{selectedCourse.code}</ThemedText>
              {departmentName ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {departmentName}
                </ThemedText>
              ) : null}
              <ThemedText themeColor="textSecondary" type="small" style={styles.centerText}>
                This code is fixed for this course — print it or leave it displayed. Students scan it,
                then confirm with their ID QR code.
              </ThemedText>
              {/* This is the QR code students point their camera at — it's the
                  same image every time for this course (see encodeQrPayload) */}
              <ThemedView style={styles.qrWrapper}>
                <QrCode
                  ref={qrRef}
                  value={encodeQrPayload({ kind: 'course', courseId: selectedCourse.id })}
                />
              </ThemedView>

              {Platform.OS === 'web' ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                  Right-click the QR code above and choose &quot;Save image&quot; to download it.
                </ThemedText>
              ) : (
                <PrimaryButton
                  label="Save QR to Photos"
                  variant="secondary"
                  onPress={handleSaveQr}
                  style={styles.actionButton}
                />
              )}

              {!session && <PrimaryButton label="Start Session" onPress={handleStart} style={styles.actionButton} />}

              {session && !isFinalized && (
                <>
                  <ThemedText type="smallBold">Marks absent in {formatCountdown(remainingMs)}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Checked in: {presentEntries.length}
                  </ThemedText>
                  {presentEntries.map((entry) => (
                    <ThemedText key={entry.studentId} type="small">
                      • {entry.name} — {formatDateTime(entry.scannedAt)}
                    </ThemedText>
                  ))}
                  <PrimaryButton
                    label="End Session"
                    variant="danger"
                    onPress={handleEnd}
                    style={styles.actionButton}
                  />
                </>
              )}

              {session && isFinalized && (
                <>
                  <ThemedText type="small" themeColor="textSecondary">
                    Session ended — tap a name to correct it (e.g. a justified absence).
                  </ThemedText>

                  <ThemedText type="small" themeColor="success">
                    Present: {presentEntries.length}
                  </ThemedText>
                  {presentEntries.map((entry) => (
                    <Pressable
                      key={entry.studentId}
                      onPress={() => handleEditEntry(entry)}
                      style={({ pressed }) => pressed && styles.pressed}>
                      <ThemedText type="small">
                        • {entry.name} — {formatDateTime(entry.scannedAt)}
                      </ThemedText>
                    </Pressable>
                  ))}

                  <ThemedText type="small" themeColor="danger" style={styles.absentHeading}>
                    Absent: {absentEntries.length}
                  </ThemedText>
                  {absentEntries.map((entry) => (
                    <Pressable
                      key={entry.studentId}
                      onPress={() => handleEditEntry(entry)}
                      style={({ pressed }) => pressed && styles.pressed}>
                      <ThemedText type="small">
                        • {entry.name} — {formatDateTime(entry.scannedAt)}
                      </ThemedText>
                    </Pressable>
                  ))}

                  <PrimaryButton label="Start New Session" onPress={handleStart} style={styles.actionButton} />
                </>
              )}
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
  },
  title: {
    fontSize: 32,
    lineHeight: 38,
  },
  actionButton: {
    alignSelf: 'stretch',
  },
  sessionCard: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.two,
    alignItems: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  qrWrapper: {
    padding: Spacing.three,
    backgroundColor: 'transparent',
  },
  absentHeading: {
    marginTop: Spacing.two,
  },
  pressed: {
    opacity: 0.5,
  },
});
