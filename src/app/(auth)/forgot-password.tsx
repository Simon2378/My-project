// "Forgot password" flow: enter your email -> get a 6-digit code (shown
// on-screen instead of emailed, same dev-mode stand-in as sign-up's
// verification step — see data/verification.ts) -> enter the code plus a
// new password -> that becomes the account's actual saved password.

import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';

import { FormField } from '@/components/form-field';
import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { resetPassword } from '@/data/users-repository';
import { createVerificationCode, isVerificationExpired, PendingVerification } from '@/data/verification';

export default function ForgotPasswordScreen() {
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [verification, setVerification] = useState<PendingVerification | null>(null);

  const [enteredCode, setEnteredCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Doesn't check whether the account actually exists here — that's only
  // confirmed once resetPassword() is called on the next step, so this
  // step's behavior can't be used to probe which emails are registered.
  function handleSendCode() {
    setEmailError(null);
    if (!email.trim()) {
      setEmailError('Please enter your email.');
      return;
    }
    setVerification(createVerificationCode());
    setEnteredCode('');
    setNewPassword('');
    setConfirmPassword('');
    setResetError(null);
    setStep('reset');
  }

  function handleResendCode() {
    setVerification(createVerificationCode());
    setEnteredCode('');
    setResetError(null);
  }

  async function handleResetPassword() {
    setResetError(null);
    if (!verification) return;

    if (isVerificationExpired(verification)) {
      setResetError('This code has expired. Tap "Resend code" to get a new one.');
      return;
    }
    if (enteredCode.trim() !== verification.code) {
      setResetError('That code is incorrect. Please try again.');
      return;
    }
    if (!newPassword) {
      setResetError('Please enter a new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      // This actually overwrites the account's saved password.
      await resetPassword(email.trim(), newPassword);
      Alert.alert('Password reset', 'Your password has been changed. Please sign in with your new password.', [
        { text: 'OK', onPress: () => router.replace('/sign-in') },
      ]);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.select({ ios: 'padding', default: undefined })}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.card}>
          <ThemedText type="smallBold" themeColor="tint" style={styles.brand}>
            BernyTrack
          </ThemedText>

          {step === 'email' && (
            <>
              <ThemedText type="title" style={styles.title}>
                Reset password
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                Enter the email on your account and we&apos;ll send a code to reset your password.
              </ThemedText>

              <ThemedView style={styles.form}>
                <FormField
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="you@gmail.com"
                />
                {emailError ? (
                  <ThemedText themeColor="danger" type="small">
                    {emailError}
                  </ThemedText>
                ) : null}
                <PrimaryButton label="Send Code" onPress={handleSendCode} />
                <PrimaryButton label="Back to Sign In" variant="secondary" onPress={() => router.back()} />
              </ThemedView>
            </>
          )}

          {step === 'reset' && (
            <>
              <ThemedText type="title" style={styles.title}>
                Enter code
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                We sent a 6-digit code to {email}. Enter it below with your new password.
              </ThemedText>

              {/* Stand-in for the actual email — see data/verification.ts */}
              <ThemedView type="backgroundElement" style={styles.codeCard}>
                <ThemedText type="small" themeColor="textSecondary">
                  Email sending isn&apos;t set up yet, so here&apos;s the code that would have been emailed:
                </ThemedText>
                <ThemedText type="title" style={styles.codeDisplay}>
                  {verification?.code}
                </ThemedText>
              </ThemedView>

              <ThemedView style={styles.form}>
                <FormField
                  label="Confirmation code"
                  value={enteredCode}
                  onChangeText={setEnteredCode}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="123456"
                />
                <FormField
                  label="New password"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                />
                <FormField
                  label="Confirm new password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                />

                {resetError ? (
                  <ThemedText themeColor="danger" type="small">
                    {resetError}
                  </ThemedText>
                ) : null}

                <PrimaryButton label="Reset Password" loading={loading} onPress={handleResetPassword} />
                <PrimaryButton label="Resend code" variant="secondary" onPress={handleResendCode} />
                <PrimaryButton label="Back" variant="secondary" onPress={() => setStep('email')} />
              </ThemedView>
            </>
          )}
        </ThemedView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  card: {
    width: '100%',
    maxWidth: MaxContentWidth / 2,
    gap: Spacing.three,
  },
  brand: {
    fontSize: 18,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  title: {
    fontSize: 32,
    lineHeight: 38,
  },
  form: {
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  codeCard: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    alignItems: 'center',
    gap: Spacing.two,
  },
  codeDisplay: {
    fontSize: 36,
    letterSpacing: 6,
  },
});
