// Thin wrapper around the react-native-qrcode-svg library so QR codes drawn
// anywhere in the app (course session QR, department QR, student ID QR)
// automatically match light/dark mode and, when a `fileName` is given,
// come with their own "save to Photos" button — so every QR code in the
// app can be saved to the gallery consistently, not just one screen.

import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { saveImageToGallery } from '@/data/save-image-to-gallery';

export type QrCodeProps = {
  value: string;
  size?: number;
  // When provided, shows a "Save to Photos" button (native) or a
  // right-click hint (web) below the QR, saving it as `${fileName}.png`.
  // Omit on QR codes that don't need to be individually saveable.
  fileName?: string;
};

export type QrCodeHandle = {
  toDataURL: (callback: (dataURL: string) => void) => void;
};

export const QrCode = forwardRef<QrCodeHandle, QrCodeProps>(function QrCode(
  { value, size = 220, fileName },
  ref,
) {
  // react-native-qrcode-svg exposes its internal ref (with toDataURL) via
  // this `getRef` callback prop rather than a normal React ref.
  const internalRef = useRef<{ toDataURL: (callback: (dataURL: string) => void) => void } | null>(null);
  const [saving, setSaving] = useState(false);

  useImperativeHandle(ref, () => ({
    toDataURL: (callback) => internalRef.current?.toDataURL(callback),
  }));

  function handleSave() {
    if (!fileName || saving) return;
    internalRef.current?.toDataURL(async (base64) => {
      setSaving(true);
      try {
        await saveImageToGallery(base64, `${fileName}.png`);
        Alert.alert('Saved', 'The QR code was saved to your Photos.');
      } catch (err) {
        Alert.alert('Could not save', err instanceof Error ? err.message : 'Something went wrong.');
      } finally {
        setSaving(false);
      }
    });
  }

  return (
    <View style={styles.container}>
      <QRCode
        value={value}
        size={size}
        // Always black-on-white, regardless of app theme. Camera scanners
        // (and ML Kit/AVFoundation barcode readers in particular) are
        // unreliable at reading inverted-polarity QR codes — in dark mode
        // this used to render white modules on a black background, which is
        // why scans were silently failing to register.
        color="#000000"
        backgroundColor="#ffffff"
        ecl="M"
        getRef={(component) => {
          internalRef.current = component;
        }}
      />
      {fileName ? (
        Platform.OS === 'web' ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
            Right-click the QR code and choose &quot;Save image&quot; to download it.
          </ThemedText>
        ) : (
          <PrimaryButton
            label="Save to Photos"
            variant="secondary"
            loading={saving}
            onPress={handleSave}
            style={styles.saveButton}
          />
        )
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  hint: {
    marginTop: Spacing.two,
    textAlign: 'center',
    maxWidth: 220,
  },
  saveButton: {
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
});
