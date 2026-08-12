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

import { File, Paths } from "expo-file-system";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  AttendanceRosterList,
  AttendanceRosterRow,
} from "@/components/attendance-roster-list";
import { PrimaryButton } from "@/components/primary-button";
import { QrCode, QrCodeHandle } from "@/components/qr-code";
import { SelectField } from "@/components/select-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, Spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import {
  closeSession,
  createSession,
  encodeQrPayload,
  getActiveSessionForCourse,
  listRecordsForSession,
  markAbsentForSession,
  setAttendanceStatus,
} from "@/data/attendance-repository";
import { listCoursesForDepartment } from "@/data/courses-repository";
import { findDepartment } from "@/data/departments-repository";
import { formatDateTime } from "@/data/format-date";
import {
  findStudentByStudentId,
  listStudentsForDepartmentLevel,
} from "@/data/users-repository";
import { registerUssdSession } from "@/data/ussd-service";
import {
  AttendanceSession,
  AttendanceStatus,
  Course,
  StudentAccount,
} from "@/types/models";

type AttendanceEntry = {
  studentId: string;
  name: string;
  status: AttendanceStatus;
  scannedAt: number;
};

// Turns milliseconds into a "4:59" style countdown string.
function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export default function LecturerSessionScreen() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [entries, setEntries] = useState<AttendanceEntry[]>([]);
  const [roster, setRoster] = useState<StudentAccount[]>([]);
  const [departmentName, setDepartmentName] = useState("");
  const [ussdCode, setUssdCode] = useState<string | null>(null);
  const [ussdDialString, setUssdDialString] = useState<string | null>(null);
  const [ussdMessage, setUssdMessage] = useState<string | null>(null);
  // Guards against running the auto-finalize (mark absentees + close)
  // more than once for the same session as the countdown re-renders every second.
  const finalizedSessionIdRef = useRef<string | null>(null);
  // Lets handleSaveQr reach into the rendered QR code to grab its image data.
  const qrRef = useRef<QrCodeHandle>(null);

  const selectedCourse = courses.find((course) => course.id === courseId);
  const presentEntries = entries.filter((entry) => entry.status === "present");
  const absentEntries = entries.filter((entry) => entry.status === "absent");
  const rosterRows = useMemo<AttendanceRosterRow[]>(() => {
    const entryMap = new Map(
      entries.map((entry) => [entry.studentId, entry.status]),
    );
    return roster.map((student) => ({
      studentId: student.studentId,
      name: student.fullName,
      status:
        (entryMap.get(student.studentId) as AttendanceStatus | undefined) ??
        "pending",
    }));
  }, [entries, roster]);

  // Load every course in the lecturer's department (any level) for the picker.
  useEffect(() => {
    if (!user) return;
    let isMounted = true;
    (async () => {
      try {
        const cs = await listCoursesForDepartment(user.departmentId);
        if (isMounted) {
          setCourses(cs);
          if (!courseId && cs.length > 0) {
            setCourseId(cs[0].id);
          }
        }
      } catch (err) {
        console.warn("Failed to load courses:", err);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [user, courseId]);

  // Resolve the department name for whichever course is currently picked,
  // so the card can show it alongside the course code.
  useEffect(() => {
    if (!selectedCourse) {
      setDepartmentName("");
      setRoster([]);
      return;
    }
    (async () => {
      try {
        const [department, students] = await Promise.all([
          findDepartment(selectedCourse.departmentId),
          listStudentsForDepartmentLevel(
            selectedCourse.departmentId,
            selectedCourse.level,
          ),
        ]);
        setDepartmentName(department?.name ?? "");
        setRoster(students);
      } catch (err) {
        console.warn("Failed to resolve department name or roster:", err);
        setDepartmentName("");
        setRoster([]);
      }
    })();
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
    (async () => {
      try {
        const found = await getActiveSessionForCourse(courseId);
        setSession(found ?? null);
      } catch (err) {
        console.warn("Failed to get active session:", err);
        setSession(null);
      }
    })();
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
    try {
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
    } catch (err) {
      console.warn("Failed to refresh entries:", err);
      setEntries([]);
    }
  }

  async function finalizeSession(sessionToFinalize: AttendanceSession) {
    if (!selectedCourse || !user || user.role !== "lecturer") return;
    if (finalizedSessionIdRef.current === sessionToFinalize.id) return;
    finalizedSessionIdRef.current = sessionToFinalize.id;

    try {
      await markAbsentForSession(
        sessionToFinalize,
        selectedCourse.departmentId,
        selectedCourse.level,
      );
      await closeSession(sessionToFinalize.id);
      setSession((current) =>
        current && current.id === sessionToFinalize.id
          ? { ...current, closedAt: Date.now() }
          : current,
      );
      await refreshEntries();
    } catch (err) {
      console.warn("Failed to auto-finalize session:", err);
      finalizedSessionIdRef.current = null;
    }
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
    if (!session || !selectedCourse) return;
    if (session.closedAt) return;

    if (remainingMs <= 0 || session.expiresAt <= Date.now()) {
      void finalizeSession(session);
    }
  }, [session, remainingMs, selectedCourse]);

  if (!user || user.role !== "lecturer") return null;

  const isFinalized = !!session?.closedAt;

  async function handleStart() {
    if (!user || !courseId) return;
    finalizedSessionIdRef.current = null;
    try {
      const newSession = await createSession(courseId, user.id);
      setSession(newSession);
      setUssdCode(null);
      setUssdDialString(null);
      setUssdMessage(null);
    } catch (err) {
      Alert.alert(
        "Unable to start session",
        err instanceof Error ? err.message : "Something went wrong.",
      );
    }
  }

  async function handleGenerateUssdCode() {
    if (!session || !selectedCourse || !user) return;
    try {
      const result = await registerUssdSession({
        sessionId: session.id,
        courseId: selectedCourse.id,
        lecturerId: user.id,
        expiresAt: session.expiresAt,
      });
      setUssdCode(result.code);
      setUssdDialString(result.dialString);
      setUssdMessage(result.instructions);
    } catch (err) {
      console.warn("Failed to generate USSD code:", err);
      setUssdMessage("We could not generate a USSD code right now.");
    }
  }

  // Saves the currently-shown QR code as an image in the phone's Photos
  // app, so it can be printed or shared. Native only — expo-media-library
  // has no web support, so the web build shows a "right-click to save"
  // hint instead (see the JSX below). The import itself is dynamic, not
  // just the usage: expo-media-library throws as soon as it's evaluated
  // on web (its module top-level extends a native-only base class), so a
  // static import would crash the web bundle even though this function is
  // never called there.
  function handleSaveQr() {
    if (!selectedCourse) return;
    qrRef.current?.toDataURL(async (base64) => {
      try {
        const { Asset, requestPermissionsAsync } =
          await import("expo-media-library");
        const permission = await requestPermissionsAsync();
        if (!permission.granted) {
          Alert.alert(
            "Permission needed",
            "Allow photo library access to save the QR code.",
          );
          return;
        }
        const file = new File(Paths.cache, `${selectedCourse.code}-qr.png`);
        file.write(base64, { encoding: "base64" });
        await Asset.create(file.uri);
        Alert.alert(
          "Saved",
          `${selectedCourse.code}'s QR code was saved to your Photos.`,
        );
      } catch (err) {
        Alert.alert(
          "Could not save",
          err instanceof Error ? err.message : "Something went wrong.",
        );
      }
    });
  }

  // Ending early still goes through the same finalize step as running out
  // the clock — whoever hasn't scanned yet gets marked absent right away.
  async function handleEnd() {
    if (!session || !selectedCourse) return;
    finalizedSessionIdRef.current = session.id;
    try {
      await markAbsentForSession(
        session,
        selectedCourse.departmentId,
        selectedCourse.level,
      );
      await closeSession(session.id);
      setSession((current) =>
        current ? { ...current, closedAt: Date.now() } : current,
      );
    } catch (err) {
      Alert.alert(
        "Unable to end session",
        err instanceof Error ? err.message : "Something went wrong.",
      );
    }
  }

  // Tapping a name on the finalized summary asks for confirmation, then
  // flips that student's status — this is how a justified absence gets corrected.
  function handleEditEntry(row: AttendanceRosterRow) {
    if (!user || !session) return;
    const entry = entries.find(
      (candidate) => candidate.studentId === row.studentId,
    );
    if (!entry) return;
    const nextStatus: AttendanceStatus =
      entry.status === "present" ? "absent" : "present";
    Alert.alert(
      `Mark ${entry.name} as ${nextStatus === "present" ? "Present" : "Absent"}?`,
      nextStatus === "present"
        ? "Use this if the student had a valid justification for missing the scan."
        : "This removes their attendance for this session.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: async () => {
            await setAttendanceStatus(
              session,
              entry.studentId,
              nextStatus,
              user.id,
            );
            await refreshEntries();
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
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
              <ThemedText
                themeColor="textSecondary"
                type="small"
                style={styles.centerText}
              >
                This code is fixed for this course — print it or leave it
                displayed. Students scan it, then confirm with their ID QR code.
              </ThemedText>
              {/* This is the QR code students point their camera at — it's the
                  same image every time for this course (see encodeQrPayload) */}
              <ThemedView style={styles.qrWrapper}>
                <QrCode
                  ref={qrRef}
                  value={encodeQrPayload({
                    kind: "course",
                    courseId: selectedCourse.id,
                  })}
                />
              </ThemedView>

              <ThemedView type="backgroundElement" style={styles.qrCard}>
                <ThemedText type="smallBold">Department QR code</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Students can scan this instead of the course QR code if your
                  department is using the department attendance code.
                </ThemedText>
                <ThemedView style={styles.qrWrapper}>
                  <QrCode
                    value={encodeQrPayload({
                      kind: "department",
                      departmentId: selectedCourse.departmentId,
                    })}
                  />
                </ThemedView>
              </ThemedView>

              <ThemedText
                type="small"
                themeColor="textSecondary"
                style={styles.centerText}
              >
                Both QR codes can be saved to your phone gallery for printing or
                sharing.
              </ThemedText>

              {Platform.OS === "web" ? (
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={styles.centerText}
                >
                  Right-click the QR code above and choose &quot;Save
                  image&quot; to download it.
                </ThemedText>
              ) : (
                <PrimaryButton
                  label="Save QR to Photos"
                  variant="secondary"
                  onPress={handleSaveQr}
                  style={styles.actionButton}
                />
              )}

              {!session && (
                <PrimaryButton
                  label="Start Session"
                  onPress={handleStart}
                  style={styles.actionButton}
                />
              )}

              {session && !isFinalized && (
                <PrimaryButton
                  label="Generate USSD fallback"
                  variant="secondary"
                  onPress={handleGenerateUssdCode}
                  style={styles.actionButton}
                />
              )}

              {ussdDialString ? (
                <ThemedView type="backgroundElement" style={styles.infoCard}>
                  <ThemedText type="smallBold">USSD attendance code</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Share this dial string with students who do not have a
                    smartphone.
                  </ThemedText>
                  <ThemedText type="smallBold">{ussdDialString}</ThemedText>
                  {ussdCode ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      One-time code: {ussdCode}
                    </ThemedText>
                  ) : null}
                  {ussdMessage ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {ussdMessage}
                    </ThemedText>
                  ) : null}
                </ThemedView>
              ) : null}

              <AttendanceRosterList
                title="Attendance roster"
                subtitle={
                  session
                    ? "Tap any student to correct their status after the session ends."
                    : "The current class roster is shown here while attendance is being tracked."
                }
                rows={rosterRows}
                allowEditing={!!session && isFinalized}
                onToggleStudent={handleEditEntry}
              />

              {session && !isFinalized && (
                <>
                  <ThemedText type="smallBold">
                    Marks absent in {formatCountdown(remainingMs)}
                  </ThemedText>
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
                    Session ended — tap a name to correct it (e.g. a justified
                    absence).
                  </ThemedText>

                  <ThemedText type="small" themeColor="success">
                    Present: {presentEntries.length}
                  </ThemedText>
                  {presentEntries.map((entry) => (
                    <Pressable
                      key={entry.studentId}
                      onPress={() => handleEditEntry(entry)}
                      style={({ pressed }) => pressed && styles.pressed}
                    >
                      <ThemedText type="small">
                        • {entry.name} — {formatDateTime(entry.scannedAt)}
                      </ThemedText>
                    </Pressable>
                  ))}

                  <ThemedText
                    type="small"
                    themeColor="danger"
                    style={styles.absentHeading}
                  >
                    Absent: {absentEntries.length}
                  </ThemedText>
                  {absentEntries.map((entry) => (
                    <Pressable
                      key={entry.studentId}
                      onPress={() => handleEditEntry(entry)}
                      style={({ pressed }) => pressed && styles.pressed}
                    >
                      <ThemedText type="small">
                        • {entry.name} — {formatDateTime(entry.scannedAt)}
                      </ThemedText>
                    </Pressable>
                  ))}

                  <PrimaryButton
                    label="Start New Session"
                    onPress={handleStart}
                    style={styles.actionButton}
                  />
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
    alignItems: "center",
  },
  container: {
    width: "100%",
    maxWidth: MaxContentWidth,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  title: {
    fontSize: 32,
    lineHeight: 38,
  },
  actionButton: {
    alignSelf: "stretch",
  },
  sessionCard: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.two,
    alignItems: "center",
  },
  centerText: {
    textAlign: "center",
  },
  qrWrapper: {
    padding: Spacing.three,
    backgroundColor: "transparent",
  },
  qrCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
    alignItems: "center",
  },
  infoCard: {
    alignSelf: "stretch",
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  absentHeading: {
    marginTop: Spacing.two,
  },
  pressed: {
    opacity: 0.5,
  },
});
