import { Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";

export type AttendanceRosterStatus = "present" | "absent" | "pending";

export type AttendanceRosterRow = {
  studentId: string;
  name: string;
  status: AttendanceRosterStatus;
  scannedAt?: number;
};

type AttendanceRosterListProps = {
  title: string;
  subtitle?: string;
  rows: AttendanceRosterRow[];
  allowEditing?: boolean;
  onToggleStudent?: (row: AttendanceRosterRow) => void;
};

function labelForStatus(status: AttendanceRosterStatus): string {
  if (status === "present") return "Present";
  if (status === "absent") return "Absent";
  return "Pending";
}

function colorForStatus(
  status: AttendanceRosterStatus,
): "success" | "danger" | "textSecondary" {
  if (status === "present") return "success";
  if (status === "absent") return "danger";
  return "textSecondary";
}

export function AttendanceRosterList({
  title,
  subtitle,
  rows,
  allowEditing = false,
  onToggleStudent,
}: AttendanceRosterListProps) {
  if (rows.length === 0) {
    return null;
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.header}>
        <ThemedText type="smallBold">{title}</ThemedText>
        {subtitle ? (
          <ThemedText type="small" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        ) : null}
      </View>

      {rows.map((row) => {
        const badgeColor = colorForStatus(row.status);
        const rowContent = (
          <View key={row.studentId} style={styles.row}>
            <View style={styles.rowInfo}>
              <ThemedText type="smallBold">{row.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {row.studentId}
              </ThemedText>
            </View>
            <ThemedText type="smallBold" themeColor={badgeColor}>
              {labelForStatus(row.status)}
            </ThemedText>
          </View>
        );

        if (allowEditing && onToggleStudent) {
          return (
            <Pressable
              key={row.studentId}
              onPress={() => onToggleStudent(row)}
              style={({ pressed }) => (pressed ? styles.pressed : null)}
            >
              {rowContent}
            </Pressable>
          );
        }

        return rowContent;
      })}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
    alignSelf: "stretch",
  },
  header: {
    gap: Spacing.half,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.one,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(128,128,128,0.25)",
  },
  rowInfo: {
    flex: 1,
    gap: Spacing.half,
    marginRight: Spacing.two,
  },
  pressed: {
    opacity: 0.55,
  },
});
