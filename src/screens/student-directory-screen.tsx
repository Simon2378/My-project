// The "Students" tab — lecturer-only. Every student account in the whole
// school, not just the lecturer's own department, grouped by department
// then sorted by level and name. A search box filters by name, student ID,
// or department. Read-only — this is a directory, not a roster you edit;
// attendance corrections still only happen on the Session tab.

import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FormField } from "@/components/form-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, Spacing } from "@/constants/theme";
import { listDepartments } from "@/data/departments-repository";
import { listAllStudents } from "@/data/users-repository";
import { Department, StudentAccount } from "@/types/models";

type DepartmentGroup = {
  departmentId: string;
  name: string;
  students: StudentAccount[];
};

export default function StudentDirectoryScreen() {
  const [students, setStudents] = useState<StudentAccount[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const [allStudents, deps] = await Promise.all([
          listAllStudents(),
          listDepartments(),
        ]);
        if (isMounted) {
          setStudents(allStudents);
          setDepartments(deps);
        }
      } catch (err) {
        console.warn("Failed to load students or departments:", err);
        if (isMounted) {
          setStudents([]);
          setDepartments([]);
        }
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  function departmentName(departmentId: string): string {
    return (
      departments.find((department) => department.id === departmentId)?.name ??
      "Unknown Department"
    );
  }

  // Grouping happens after filtering, so a search only shows departments
  // that actually have a matching student in them.
  const groups = useMemo<DepartmentGroup[]>(() => {
    const q = query.trim().toLowerCase();
    const filtered = !q
      ? students
      : students.filter(
          (student) =>
            student.fullName.toLowerCase().includes(q) ||
            student.studentId.toLowerCase().includes(q) ||
            departmentName(student.departmentId).toLowerCase().includes(q),
        );

    const byDepartment = new Map<string, StudentAccount[]>();
    filtered.forEach((student) => {
      const list = byDepartment.get(student.departmentId) ?? [];
      list.push(student);
      byDepartment.set(student.departmentId, list);
    });

    return Array.from(byDepartment.entries())
      .map(([departmentId, list]) => ({
        departmentId,
        name: departmentName(departmentId),
        students: [...list].sort(
          (a, b) =>
            a.level.localeCompare(b.level) ||
            a.fullName.localeCompare(b.fullName),
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, departments, query]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.container}>
          <ThemedText type="title" style={styles.title}>
            Students
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {students.length} student{students.length === 1 ? "" : "s"} across
            every department
          </ThemedText>

          <FormField
            label="Search"
            value={query}
            onChangeText={setQuery}
            placeholder="Name, student ID, or department"
            autoCapitalize="none"
          />

          {groups.length === 0 && (
            <ThemedText themeColor="textSecondary">
              No students match your search.
            </ThemedText>
          )}

          {groups.map((group) => (
            <View key={group.departmentId} style={styles.deptSection}>
              <ThemedText type="subtitle" style={styles.deptTitle}>
                {group.name}
              </ThemedText>
              {group.students.map((student) => (
                <ThemedView
                  key={student.id}
                  type="backgroundElement"
                  style={styles.studentRow}
                >
                  <View style={styles.studentInfo}>
                    <ThemedText type="smallBold">{student.fullName}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {student.studentId}
                    </ThemedText>
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    {student.level} Level
                  </ThemedText>
                </ThemedView>
              ))}
            </View>
          ))}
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
  deptSection: {
    gap: Spacing.two,
  },
  deptTitle: {
    fontSize: 18,
    lineHeight: 24,
  },
  studentRow: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.two,
  },
  studentInfo: {
    gap: Spacing.half,
  },
});
