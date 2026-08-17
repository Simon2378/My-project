// The "Home" tab — first screen you see after logging in. Shows a greeting,
// a quick-action card (different wording for lecturer vs student), and a
// list of today's classes pulled from the timetable.

import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CourseQrModal } from "@/components/course-qr-modal";
import { PrimaryButton } from "@/components/primary-button";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, Radius, Shadows, Spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { findCourse } from "@/data/courses-repository";
import { findDepartment } from "@/data/departments-repository";
import {
  listTimetableForDepartment,
  listTimetableForLecturer,
} from "@/data/timetable-repository";
import { Course, DayOfWeek, TimetableEntry } from "@/types/models";

const DAY_NAMES: DayOfWeek[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function todayName(): DayOfWeek | null {
  const jsDay = new Date().getDay();
  return DAY_NAMES[jsDay - 1] ?? null;
}

export default function HomeScreen() {
  const { user } = useAuth();
  const [departmentName, setDepartmentName] = useState("");
  const [selectedCourseForQr, setSelectedCourseForQr] = useState<Course | null>(null);
  const [todaysEntries, setTodaysEntries] = useState<
    (TimetableEntry & { course?: Course })[]
  >([]);

  // Whenever the logged-in user changes (really just once, on first login),
  // look up their department name and figure out which timetable rows are
  // "today", attaching the matching Course details to each one for display.
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const department = await findDepartment(user.departmentId);
        setDepartmentName(department?.name ?? "");

        // Lecturers only see classes for courses they're actually teaching
        // (could span multiple departments/levels); students see their own
        // department + level.
        const entries =
          user.role === "lecturer"
            ? await listTimetableForLecturer(user.id)
            : await listTimetableForDepartment(user.departmentId, user.level);
        const today = todayName();
        const entriesToday = entries.filter((entry) => entry.day === today);
        const withCourses = await Promise.all(
          entriesToday.map(async (entry) => ({
            ...entry,
            course: await findCourse(entry.courseId),
          })),
        );
        setTodaysEntries(
          withCourses.sort((a, b) => a.startTime.localeCompare(b.startTime)),
        );
      } catch (err) {
        console.warn("Failed to load home timetable:", err);
        setDepartmentName("");
        setTodaysEntries([]);
      }
    })();
  }, [user]);

  if (!user) return null; // guard for the brief moment before auth finishes loading

  const isLecturer = user.role === "lecturer";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.container}>
          <ThemedText type="title" style={styles.title}>
            Hi, {user.fullName.split(" ")[0]}
          </ThemedText>
          <ThemedText themeColor="textSecondary">
            {departmentName}
            {user.role === "student" ? ` · ${user.level} Level` : " · Lecturer"}
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.ctaCard}>
            <ThemedText type="smallBold">
              {isLecturer ? "Ready to take attendance?" : "Marking attendance?"}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {isLecturer
                ? "Start a session and display the QR code for your class to scan."
                : "Scan the course QR code shown by your lecturer, then confirm with your ID QR."}
            </ThemedText>
            {/* Jumps to the same "scan" tab you'd get by tapping it in the tab bar — it shows the
                student scan flow or the lecturer session screen depending on `user.role` */}
            <PrimaryButton
              label={isLecturer ? "Start Session" : "Scan Attendance"}
              onPress={() => router.push("/scan")}
              style={styles.ctaButton}
            />
          </ThemedView>

          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Today&apos;s classes
          </ThemedText>

          {todaysEntries.length === 0 ? (
            <ThemedText themeColor="textSecondary">
              No classes scheduled today.
            </ThemedText>
          ) : (
            todaysEntries.map((entry) => (
              <ThemedView
                key={entry.id}
                type="backgroundElement"
                style={styles.classRow}
              >
                <ThemedView style={styles.classInfo}>
                  <ThemedText type="smallBold">{entry.course?.code}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {entry.course?.title}
                  </ThemedText>
                  {entry.lecturer ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {entry.lecturer}
                    </ThemedText>
                  ) : null}
                  {entry.course && isLecturer && (
                    <PrimaryButton
                      label="View Course QR"
                      onPress={() => setSelectedCourseForQr(entry.course ?? null)}
                      style={styles.qrBtn}
                    />
                  )}
                </ThemedView>
                <ThemedView style={styles.classTime}>
                  <ThemedText type="small">
                    {entry.startTime} – {entry.endTime}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {entry.venue}
                  </ThemedText>
                </ThemedView>
              </ThemedView>
            ))
          )}
        </ThemedView>
      </ScrollView>

      <CourseQrModal
        course={selectedCourseForQr}
        visible={!!selectedCourseForQr}
        onClose={() => setSelectedCourseForQr(null)}
      />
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
  ctaCard: {
    borderRadius: Radius.lg,
    padding: Spacing.four,
    gap: Spacing.two,
    marginTop: Spacing.two,
    ...Shadows.card,
  },
  ctaButton: {
    marginTop: Spacing.one,
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.four,
  },
  sectionTitle: {
    fontSize: 20,
    lineHeight: 26,
    marginTop: Spacing.two,
  },
  classRow: {
    borderRadius: Radius.md,
    padding: Spacing.three,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    ...Shadows.card,
  },
  classInfo: {
    gap: Spacing.half,
  },
  classTime: {
    alignItems: "flex-end",
    gap: Spacing.half,
  },
  qrBtn: {
    marginTop: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    alignSelf: "flex-start",
  },
});
