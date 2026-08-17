// The last tab — profile photo, name/ID, the student's own QR code (for
// scanning during attendance or printing on an ID card), an editable
// address, and logout.

import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarPicker } from '@/components/avatar-picker';
import { FormField } from '@/components/form-field';
import { PrimaryButton } from '@/components/primary-button';
import { QrCode } from '@/components/qr-code';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { encodeQrPayload } from '@/data/attendance-repository';

export default function ProfileScreen() {
  const { user, updateProfile, signOut } = useAuth();
  const [address, setAddress] = useState(user?.address ?? '');
  const [savingAddress, setSavingAddress] = useState(false);

  if (!user) return null;

  const isStudent = user.role === 'student';

  async function handleSaveAddress() {
    setSavingAddress(true);
    try {
      await updateProfile({ address });
    } finally {
      setSavingAddress(false);
    }
  }

  // No navigation call needed after signing out — same reasoning as
  // sign-in.tsx: the root layout's <Stack.Protected> notices `user` became
  // null and switches to the (auth) screens on its own.
  async function handleLogout() {
    await signOut();
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.container}>
          <AvatarPicker
            uri={user.profileImageUri}
            fallbackInitial={user.fullName.charAt(0).toUpperCase()}
            onChange={(uri) => updateProfile({ profileImageUri: uri })}
          />

          <ThemedView style={styles.identity}>
            <ThemedText type="title" style={styles.name}>
              {user.fullName}
            </ThemedText>
            <ThemedText themeColor="textSecondary">
              {isStudent ? `${user.studentId} · ${user.level} Level` : user.staffId}
            </ThemedText>
          </ThemedView>

          {/* Only students have a studentId to encode — lecturers don't get a QR code here */}
          {isStudent && (
            <ThemedView type="backgroundElement" style={styles.qrCard}>
              <ThemedText type="smallBold">Your ID QR code</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.qrHint}>
                Show this to confirm your identity when marking attendance, or print it on your ID card.
              </ThemedText>
              <ThemedView style={styles.qrWrapper}>
                <QrCode
                  value={encodeQrPayload({ kind: 'student-id', studentId: user.studentId })}
                  fileName={`${user.studentId}-id-qr`}
                />
              </ThemedView>
            </ThemedView>
          )}

          <ThemedView style={styles.form}>
            <FormField label="Address" value={address} onChangeText={setAddress} placeholder="Your address" />
            <PrimaryButton
              label="Save Address"
              loading={savingAddress}
              onPress={handleSaveAddress}
              variant="secondary"
            />
          </ThemedView>

          <PrimaryButton label="Log Out" variant="danger" onPress={handleLogout} style={styles.logoutButton} />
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
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth / 1.5,
    padding: Spacing.four,
    gap: Spacing.four,
    alignItems: 'center',
  },
  identity: {
    alignItems: 'center',
    gap: Spacing.half,
  },
  name: {
    fontSize: 24,
    lineHeight: 30,
  },
  qrCard: {
    alignSelf: 'stretch',
    borderRadius: Spacing.three,
    padding: Spacing.four,
    alignItems: 'center',
    gap: Spacing.one,
  },
  qrHint: {
    textAlign: 'center',
  },
  qrWrapper: {
    marginTop: Spacing.two,
  },
  form: {
    alignSelf: 'stretch',
    gap: Spacing.two,
  },
  logoutButton: {
    alignSelf: 'stretch',
  },
});
