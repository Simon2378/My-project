import { Modal, Pressable, StyleSheet, View } from "react-native";

import { PrimaryButton } from "@/components/primary-button";
import { QrCode } from "@/components/qr-code";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";
import { encodeQrPayload } from "@/data/attendance-repository";
import { Course } from "@/types/models";

type CourseQrModalProps = {
  course: Course | null;
  visible: boolean;
  onClose: () => void;
};

export function CourseQrModal({ course, visible, onClose }: CourseQrModalProps) {
  if (!course) return null;

  // Must match the same encoding decodeQrPayload expects (see
  // attendance-repository.ts) -- this used to build its own
  // "COURSE:<id>" string, which decodeQrPayload's case-sensitive check
  // could never parse, so every QR shown here silently failed to scan.
  const qrValue = encodeQrPayload({ kind: "course", courseId: course.id });

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.modalContent} onPress={(e) => e.stopPropagation()}>
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedView style={styles.header}>
              <ThemedText type="subtitle" style={styles.code}>
                {course.code}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.title}>
                {course.title}
              </ThemedText>
            </ThemedView>

            <ThemedView style={styles.qrWrapper}>
              <QrCode value={qrValue} size={200} fileName={`${course.code}-qr`} />
            </ThemedView>

            <ThemedView style={styles.badge}>
              <ThemedText type="smallBold" style={styles.badgeText}>
                {qrValue}
              </ThemedText>
            </ThemedView>

            <ThemedView style={styles.infoBox}>
              <ThemedText type="smallBold">How 2FA Attendance Works:</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                1. Scan this Course QR Code first during class.
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                2. Next, scan your personal Student ID QR Code.
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                3. If submitted within 30 minutes, status is marked Present.
              </ThemedText>
            </ThemedView>

            <PrimaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </ThemedView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.four,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
  },
  card: {
    borderRadius: Spacing.four,
    padding: Spacing.four,
    alignItems: "center",
    gap: Spacing.three,
  },
  header: {
    alignItems: "center",
    gap: Spacing.half,
  },
  code: {
    fontSize: 24,
    lineHeight: 28,
  },
  title: {
    textAlign: "center",
  },
  qrWrapper: {
    padding: Spacing.three,
    backgroundColor: "#ffffff",
    borderRadius: Spacing.three,
  },
  badge: {
    backgroundColor: "rgba(10, 126, 164, 0.12)",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Spacing.two,
  },
  badgeText: {
    color: "#0a7ea4",
    fontSize: 12,
  },
  infoBox: {
    width: "100%",
    borderRadius: Spacing.two,
    padding: Spacing.three,
    backgroundColor: "rgba(0, 0, 0, 0.04)",
    gap: Spacing.half,
  },
  closeBtn: {
    width: "100%",
    marginTop: Spacing.one,
  },
});
