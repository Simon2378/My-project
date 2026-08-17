// The "Timetable" tab — the full Monday-Saturday schedule, grouped by day.
// Students see their own department + level; lecturers see only the
// classes for courses they're actually assigned to teach (which can span
// more than one department/level, e.g. a shared course taught to several
// cohorts), not their whole department's schedule.
//
// Each day gets its own accent color (constants/theme.ts's
// WeekdayAccentColors) — a colored day badge, a matching left-border
// stripe on each class card, and a matching course-code chip — purely
// visual, just makes the week easy to scan at a glance.

import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CourseQrModal } from "@/components/course-qr-modal";
import { PrimaryButton } from "@/components/primary-button";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import {
  MaxContentWidth,
  Spacing,
  WeekdayAccentColors,
} from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { findCourse } from "@/data/courses-repository";
import {
  listTimetableForDepartment,
  listTimetableForLecturer,
} from "@/data/timetable-repository";
import { Course, DayOfWeek, TimetableEntry } from "@/types/models";

const DAYS: DayOfWeek[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

type EntryWithCourse = TimetableEntry & { course?: Course };

function emptyGroups(): Record<DayOfWeek, EntryWithCourse[]> {
  return {
    Monday: [],
    Tuesday: [],
    Wednesday: [],
    Thursday: [],
    Friday: [],
    Saturday: [],
  };
}

export default function TimetableScreen() {
  const { user } = useAuth();
  const isLecturer = user?.role === "lecturer";
  const [selectedCourseForQr, setSelectedCourseForQr] = useState<Course | null>(null);
  const [entriesByDay, setEntriesByDay] =
    useState<Record<DayOfWeek, EntryWithCourse[]>>(emptyGroups());

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        // Lecturers only see classes for courses they're actually teaching
        // (could span multiple departments/levels); students see their own
        // department + level.
        const entries =
          user.role === "lecturer"
            ? await listTimetableForLecturer(user.id)
            : await listTimetableForDepartment(user.departmentId, user.level);
        // Attach each entry's Course details (code/title) so the UI doesn't
        // have to look them up separately while rendering.
        const withCourses = await Promise.all(
          entries.map(async (entry) => ({
            ...entry,
            course: await findCourse(entry.courseId),
          })),
        );
        const grouped = emptyGroups();
        withCourses.forEach((entry) => grouped[entry.day].push(entry));
        // Sort each day's classes by start time so they read top-to-bottom in order.
        DAYS.forEach((day) =>
          grouped[day].sort((a, b) => a.startTime.localeCompare(b.startTime)),
        );
        setEntriesByDay(grouped);
      } catch (err) {
        console.warn("Failed to load timetable:", err);
        setEntriesByDay(emptyGroups());
      }
    })();
  }, [user]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.container}>
          <ThemedText type="title" style={styles.title}>
            Timetable
          </ThemedText>

          {DAYS.map((day, index) => {
            const accent =
              WeekdayAccentColors[index % WeekdayAccentColors.length];
            const dayEntries = entriesByDay[day];
            return (
              <ThemedView key={day} style={styles.daySection}>
                <View style={styles.dayHeaderRow}>
                  <View style={[styles.dayBadge, { backgroundColor: accent }]}>
                    <ThemedText type="smallBold" style={styles.dayBadgeText}>
                      {day}
                    </ThemedText>
                  </View>
                  {dayEntries.length > 0 && (
                    <ThemedText type="small" themeColor="textSecondary">
                      {dayEntries.length} class
                      {dayEntries.length === 1 ? "" : "es"}
                    </ThemedText>
                  )}
                </View>

                {dayEntries.length === 0 ? (
                  <ThemedText themeColor="textSecondary" type="small">
                    No classes
                  </ThemedText>
                ) : (
                  dayEntries.map((entry) => (
                    <ThemedView
                      key={entry.id}
                      type="backgroundElement"
                      style={[styles.classRow, { borderLeftColor: accent }]}
                    >
                      <View style={styles.classInfo}>
                        <View
                          style={[
                            styles.codeBadge,
                            { backgroundColor: `${accent}22` },
                          ]}
                        >
                          <ThemedText
                            type="smallBold"
                            style={{ color: accent }}
                          >
                            {entry.course?.code}
                          </ThemedText>
                        </View>
                        <ThemedText type="small">
                          {entry.course?.title}
                        </ThemedText>
                        {entry.lecturer ? (
                          <ThemedText type="small" themeColor="textSecondary">
                            {entry.lecturer}
                          </ThemedText>
                        ) : null}
                        <ThemedText type="small" themeColor="textSecondary">
                          {entry.venue}
                        </ThemedText>
                        {entry.course && isLecturer && (
                          <PrimaryButton
                            label="Course QR"
                            onPress={() => setSelectedCourseForQr(entry.course ?? null)}
                            style={styles.qrBtn}
                          />
                        )}
                      </View>
                      <View
                        style={[
                          styles.timePill,
                          { backgroundColor: `${accent}18` },
                        ]}
                      >
                        <ThemedText type="smallBold" style={{ color: accent }}>
                          {entry.startTime}
                        </ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {entry.endTime}
                        </ThemedText>
                      </View>
                    </ThemedView>
                  ))
                )}
              </ThemedView>
            );
          })}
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
    gap: Spacing.four,
  },
  title: {
    fontSize: 32,
    lineHeight: 38,
  },
  daySection: {
    gap: Spacing.two,
  },
  dayHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dayBadge: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Spacing.five,
  },
  dayBadgeText: {
    color: "#ffffff",
  },
  classRow: {
    borderRadius: Spacing.three,
    borderLeftWidth: 4,
    padding: Spacing.three,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.two,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  classInfo: {
    gap: Spacing.half,
    flexShrink: 1,
  },
  codeBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Spacing.two,
    marginBottom: Spacing.half,
  },
  timePill: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
    alignItems: "center",
    gap: Spacing.half,
  },
  qrBtn: {
    marginTop: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    alignSelf: "flex-start",
  },
});
