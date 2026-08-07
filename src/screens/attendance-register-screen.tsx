// The attendance register, shown under the "Register" tab for both roles.
// Lecturers pick from every course in their department (any level, same
// list as the Session screen); students pick from courses at their own
// level (same restriction as the Timetable tab), which naturally limits
// them to courses they're actually enrolled in.
//
// Either way it renders the exact same grid: one row per week (i.e. per
// attendance session ever held for that course, oldest first), one column
// per student in that course's department + level (the same roster used
// to auto-mark absences) — including the viewing student themselves, if
// they're the one looking at it. It's read-only for everyone; only the
// lecturer's Session screen (tapping a name on a just-ended session) can
// actually change a record. Each box is ✓ (present), ✗ (absent), or –
// (session not finalized yet, so this student hasn't been recorded either way).

import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SelectField } from "@/components/select-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, Spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import {
  listRecordsForSession,
  listSessionsForCourse,
} from "@/data/attendance-repository";
import { listCoursesForDepartment } from "@/data/courses-repository";
import { formatDateTime } from "@/data/format-date";
import { listStudentsForDepartmentLevel } from "@/data/users-repository";
import { Course, StudentAccount } from "@/types/models";

type CellValue = "present" | "absent" | "pending";

type WeekRow = {
  sessionId: string;
  label: string; // "Week 1", "Week 2", …
  dateLabel: string; // when that session was held
  cellsByStudentId: Record<string, CellValue>;
};

const LABEL_COL_WIDTH = 96;
const STUDENT_COL_WIDTH = 92;

export default function AttendanceRegisterScreen() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [roster, setRoster] = useState<StudentAccount[]>([]);
  const [weeks, setWeeks] = useState<WeekRow[]>([]);

  const selectedCourse = courses.find((course) => course.id === courseId);

  // Lecturers see every course in their department; students only see
  // courses at their own level, same restriction as the Timetable tab.
  useEffect(() => {
    if (!user) return;
    const level = user.role === "student" ? user.level : undefined;
    let isMounted = true;
    (async () => {
      try {
        const cs = await listCoursesForDepartment(user.departmentId, level);
        if (isMounted) setCourses(cs);
      } catch (err) {
        console.warn("Failed to load courses:", err);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [user]);

  // Whenever a course is picked, rebuild the whole grid: the roster (this
  // course's department + level), every session ever held for it, and each
  // student's status in each of those sessions.
  useEffect(() => {
    if (!selectedCourse) {
      setRoster([]);
      setWeeks([]);
      return;
    }
    (async () => {
      try {
        const [students, sessions] = await Promise.all([
          listStudentsForDepartmentLevel(
            selectedCourse.departmentId,
            selectedCourse.level,
          ),
          listSessionsForCourse(selectedCourse.id),
        ]);
        setRoster(students);

        const weekRows = await Promise.all(
          sessions.map(async (session, index) => {
            const records = await listRecordsForSession(session.id);
            const cellsByStudentId: Record<string, CellValue> = {};
            for (const student of students) {
              const record = records.find(
                (r) => r.studentId === student.studentId,
              );
              cellsByStudentId[student.studentId] = record
                ? record.status
                : "pending";
            }
            return {
              sessionId: session.id,
              label: `Week ${index + 1}`,
              dateLabel: formatDateTime(session.createdAt),
              cellsByStudentId,
            };
          }),
        );
        setWeeks(weekRows);
      } catch (err) {
        console.warn("Failed to load roster/sessions:", err);
        setRoster([]);
        setWeeks([]);
      }
    })();
  }, [selectedCourse]);

  if (!user) return null;

  function symbolFor(value: CellValue): {
    text: string;
    color: "success" | "danger" | "textSecondary";
  } {
    if (value === "present") return { text: "✓", color: "success" };
    if (value === "absent") return { text: "✗", color: "danger" };
    return { text: "–", color: "textSecondary" };
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.container}>
          <ThemedText type="title" style={styles.title}>
            Attendance Register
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
            <ThemedText type="small" themeColor="textSecondary">
              {roster.length} student{roster.length === 1 ? "" : "s"} ·{" "}
              {weeks.length} session
              {weeks.length === 1 ? "" : "s"} recorded
            </ThemedText>
          )}

          {selectedCourse && roster.length === 0 && (
            <ThemedText themeColor="textSecondary">
              No students are registered in {selectedCourse.level} Level for
              this department yet.
            </ThemedText>
          )}

          {selectedCourse && roster.length > 0 && weeks.length === 0 && (
            <ThemedText themeColor="textSecondary">
              No sessions have been held for this course yet.
            </ThemedText>
          )}

          {selectedCourse && roster.length > 0 && weeks.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator
              style={styles.gridScroll}
            >
              <View>
                {/* Header row: student names across the top */}
                <View style={styles.row}>
                  <ThemedView
                    type="backgroundElement"
                    style={[styles.cell, styles.labelCell, styles.headerCell]}
                  >
                    <ThemedText type="small" themeColor="textSecondary">
                      Week
                    </ThemedText>
                  </ThemedView>
                  {roster.map((student) => (
                    <ThemedView
                      key={student.id}
                      type="backgroundElement"
                      style={[styles.cell, styles.headerCell]}
                    >
                      <ThemedText
                        type="small"
                        numberOfLines={2}
                        style={styles.headerName}
                      >
                        {student.fullName}
                      </ThemedText>
                    </ThemedView>
                  ))}
                </View>

                {/* One row per week — a box per student showing present/absent/pending */}
                {weeks.map((week) => (
                  <View key={week.sessionId} style={styles.row}>
                    <View style={[styles.cell, styles.labelCell]}>
                      <ThemedText type="smallBold">{week.label}</ThemedText>
                      <ThemedText
                        type="small"
                        themeColor="textSecondary"
                        numberOfLines={1}
                      >
                        {week.dateLabel}
                      </ThemedText>
                    </View>
                    {roster.map((student) => {
                      const symbol = symbolFor(
                        week.cellsByStudentId[student.studentId],
                      );
                      return (
                        <View key={student.id} style={styles.cell}>
                          <ThemedText
                            type="smallBold"
                            themeColor={symbol.color}
                          >
                            {symbol.text}
                          </ThemedText>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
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
  gridScroll: {
    alignSelf: "stretch",
  },
  row: {
    flexDirection: "row",
  },
  cell: {
    width: STUDENT_COL_WIDTH,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
    alignItems: "center",
    justifyContent: "center",
    borderRightWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(128,128,128,0.3)",
  },
  labelCell: {
    width: LABEL_COL_WIDTH,
    alignItems: "flex-start",
  },
  headerCell: {
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  headerName: {
    textAlign: "center",
  },
});
