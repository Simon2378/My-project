// The attendance register, shown under the "Register" tab for both roles.
// Lecturers pick from every course in their department (any level, same
// list as the Session screen); students pick from courses at their own
// level (same restriction as the Timetable tab), which naturally limits
// them to courses they're actually enrolled in.
//
// Either way it renders the exact same grid: one row per student in that
// course's department + level (the same roster used to auto-mark
// absences) — including the viewing student themselves, if they're the
// one looking at it — and one column per week (i.e. per attendance
// session ever held for that course, oldest first, labeled W1, W2, …).
// It's read-only for everyone; only the lecturer's Session screen (tapping
// a name on a just-ended session) can actually change a record. Each box
// is ✓ (present), ✗ (absent), or – (session not finalized yet, so this
// student hasn't been recorded either way).

import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PrimaryButton } from "@/components/primary-button";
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
import {
  CellValue,
  exportAttendanceCsv,
  exportAttendancePdf,
} from "@/data/export-attendance";
import { formatDateTime } from "@/data/format-date";
import { listStudentsForDepartmentLevel } from "@/data/users-repository";
import { Course } from "@/types/models";

type WeekColumn = {
  sessionId: string;
  label: string; // "W1", "W2", …
  dateLabel: string; // when that session was held
};

type StudentRow = {
  studentId: string;
  name: string;
  cellsBySessionId: Record<string, CellValue>;
};

const LABEL_COL_WIDTH = 140;
const WEEK_COL_WIDTH = 76;

export default function AttendanceRegisterScreen() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [weekColumns, setWeekColumns] = useState<WeekColumn[]>([]);
  const [studentRows, setStudentRows] = useState<StudentRow[]>([]);
  const [exportingFormat, setExportingFormat] = useState<
    "csv" | "pdf" | null
  >(null);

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

  // Whenever a course is picked, rebuild the whole grid: one week column
  // per session ever held for this course, and one row per student (this
  // course's department + level) with their status in each of those
  // sessions.
  useEffect(() => {
    if (!selectedCourse) {
      setWeekColumns([]);
      setStudentRows([]);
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

        const recordsBySession = await Promise.all(
          sessions.map((session) => listRecordsForSession(session.id)),
        );

        setWeekColumns(
          sessions.map((session, index) => ({
            sessionId: session.id,
            label: `W${index + 1}`,
            dateLabel: formatDateTime(session.createdAt),
          })),
        );

        setStudentRows(
          students.map((student) => {
            const cellsBySessionId: Record<string, CellValue> = {};
            sessions.forEach((session, index) => {
              const records = recordsBySession[index];
              const record = records.find(
                (r) => r.studentId === student.studentId,
              );
              cellsBySessionId[session.id] = record
                ? record.status
                : session.closedAt || session.expiresAt <= Date.now()
                  ? "absent"
                  : "pending";
            });
            return {
              studentId: student.studentId,
              name: student.fullName,
              cellsBySessionId,
            };
          }),
        );
      } catch (err) {
        console.warn("Failed to load roster/sessions:", err);
        setWeekColumns([]);
        setStudentRows([]);
      }
    })();
  }, [selectedCourse]);

  async function handleExport(format: "csv" | "pdf") {
    if (!selectedCourse || exportingFormat) return;
    setExportingFormat(format);
    try {
      const input = {
        courseCode: selectedCourse.code,
        courseTitle: selectedCourse.title,
        level: selectedCourse.level,
        weeks: weekColumns.map((week) => ({
          label: week.label,
          dateLabel: week.dateLabel,
        })),
        students: studentRows.map((student) => ({
          studentId: student.studentId,
          name: student.name,
          cells: weekColumns.map(
            (week) => student.cellsBySessionId[week.sessionId],
          ),
        })),
      };
      if (format === "csv") {
        await exportAttendanceCsv(input);
      } else {
        await exportAttendancePdf(input);
      }
    } catch (err) {
      console.warn(`Failed to export attendance as ${format}:`, err);
      Alert.alert(
        "Export failed",
        `We couldn't export the attendance register as ${format.toUpperCase()}. Please try again.`,
      );
    } finally {
      setExportingFormat(null);
    }
  }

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
              {studentRows.length} student{studentRows.length === 1 ? "" : "s"}{" "}
              · {weekColumns.length} week
              {weekColumns.length === 1 ? "" : "s"} recorded
            </ThemedText>
          )}

          {/* Bulk export of the whole grid is a reporting feature, not
              something a student needs to pull down for their classmates —
              only offered to lecturers. */}
          {user.role === "lecturer" &&
            selectedCourse &&
            studentRows.length > 0 &&
            weekColumns.length > 0 && (
              <View style={styles.exportRow}>
                <PrimaryButton
                  label="Export CSV"
                  variant="secondary"
                  loading={exportingFormat === "csv"}
                  disabled={exportingFormat !== null}
                  onPress={() => handleExport("csv")}
                  style={styles.exportButton}
                />
                <PrimaryButton
                  label="Export PDF"
                  variant="secondary"
                  loading={exportingFormat === "pdf"}
                  disabled={exportingFormat !== null}
                  onPress={() => handleExport("pdf")}
                  style={styles.exportButton}
                />
              </View>
            )}

          {selectedCourse && studentRows.length === 0 && (
            <ThemedText themeColor="textSecondary">
              No students are registered for this course yet.
            </ThemedText>
          )}

          {selectedCourse &&
            studentRows.length > 0 &&
            weekColumns.length === 0 && (
              <ThemedText themeColor="textSecondary">
                No sessions have been held for this course yet.
              </ThemedText>
            )}

          {selectedCourse &&
            studentRows.length > 0 &&
            weekColumns.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator
                style={styles.gridScroll}
              >
                <View>
                  {/* Header row: W1, W2, … across the top, one per session held */}
                  <View style={styles.row}>
                    <ThemedView
                      type="backgroundElement"
                      style={[styles.cell, styles.labelCell, styles.headerCell]}
                    >
                      <ThemedText type="small" themeColor="textSecondary">
                        Student
                      </ThemedText>
                    </ThemedView>
                    {weekColumns.map((week) => (
                      <ThemedView
                        key={week.sessionId}
                        type="backgroundElement"
                        style={[styles.cell, styles.weekCell, styles.headerCell]}
                      >
                        <ThemedText type="smallBold">{week.label}</ThemedText>
                        <ThemedText
                          type="small"
                          themeColor="textSecondary"
                          numberOfLines={1}
                          style={styles.weekDate}
                        >
                          {week.dateLabel}
                        </ThemedText>
                      </ThemedView>
                    ))}
                  </View>

                  {/* One row per student — a box per week showing present/absent/pending */}
                  {studentRows.map((student) => (
                    <View key={student.studentId} style={styles.row}>
                      <View style={[styles.cell, styles.labelCell]}>
                        <ThemedText
                          type="smallBold"
                          numberOfLines={2}
                          style={styles.studentName}
                        >
                          {student.name}
                        </ThemedText>
                      </View>
                      {weekColumns.map((week) => {
                        const symbol = symbolFor(
                          student.cellsBySessionId[week.sessionId],
                        );
                        return (
                          <View
                            key={week.sessionId}
                            style={[styles.cell, styles.weekCell]}
                          >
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
  exportRow: {
    flexDirection: "row",
    gap: Spacing.two,
  },
  exportButton: {
    flex: 1,
    paddingVertical: Spacing.two,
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
    width: WEEK_COL_WIDTH,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
    alignItems: "center",
    justifyContent: "center",
    borderRightWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(128,128,128,0.3)",
  },
  weekCell: {
    width: WEEK_COL_WIDTH,
  },
  weekDate: {
    textAlign: "center",
  },
  labelCell: {
    width: LABEL_COL_WIDTH,
    alignItems: "flex-start",
  },
  headerCell: {
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  studentName: {
    textAlign: "left",
  },
});
