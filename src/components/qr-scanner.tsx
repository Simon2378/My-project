// A live camera view that watches for a QR code and calls `onScanned` once
// with whatever text it found. Used twice in a row by student-scan-screen.tsx
// (once for the course QR, once for the student ID QR) — each usage gets
// its own QrScanner instance so they don't interfere with each other.

import { CameraView, useCameraPermissions } from "expo-camera";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { PrimaryButton } from "@/components/primary-button";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";

export type QrScannerProps = {
  onScanned: (data: string) => void;
  resetKey?: number;
};

export function QrScanner({ onScanned, resetKey }: QrScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  // Without this, the camera keeps firing onBarcodeScanned many times per
  // second while the QR code is in frame, calling onScanned repeatedly for
  // the same code. `locked` makes sure we only report the first successful
  // scan; the parent screen resets it by changing the `resetKey` prop.
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    setLocked(false);
  }, [resetKey]);

  if (!permission) return null; // still figuring out whether we have camera permission

  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <ThemedText themeColor="textSecondary" style={styles.permissionText}>
          Camera access is needed to scan QR codes.
        </ThemedText>
        <PrimaryButton
          label="Grant Camera Access"
          onPress={requestPermission}
        />
      </View>
    );
  }

  return (
    <View style={styles.cameraContainer}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={(result) => {
          if (locked) return;
          setLocked(true);
          onScanned(result.data);
        }}
      />
      {/* Just a decorative white square overlay showing where to line up the QR code — purely visual, doesn't affect scanning */}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.frame]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  permissionContainer: {
    alignItems: "center",
    gap: Spacing.three,
    padding: Spacing.four,
  },
  permissionText: {
    textAlign: "center",
  },
  cameraContainer: {
    width: "100%",
    aspectRatio: 3 / 4,
    borderRadius: Spacing.three,
    overflow: "hidden",
    maxWidth: 420,
  },
  camera: {
    flex: 1,
  },
  frame: {
    margin: Spacing.six,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.8)",
    borderRadius: Spacing.three,
  },
});
