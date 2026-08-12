// "Forgot password" flow: enter your email -> send a real password reset
// email through Supabase Auth. The user then clicks the link in their
// email to complete the reset, instead of entering a local verification code.

import { router } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";

import { FormField } from "@/components/form-field";
import { PrimaryButton } from "@/components/primary-button";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, Radius, Shadows, Spacing } from "@/constants/theme";
import { resetPassword } from "@/data/users-repository";

export default function ForgotPasswordScreen() {
  const [step, setStep] = useState<"email" | "sent">("email");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Doesn't check whether the account actually exists here — that's only
  // confirmed once resetPassword() is called on the next step, so this
  // step's behavior can't be used to probe which emails are registered.
  async function handleSendCode() {
    setEmailError(null);
    setResetError(null);

    if (!email.trim()) {
      setEmailError("Please enter your email.");
      return;
    }

    setLoading(true);
    try {
      await resetPassword(email.trim());
      setStep("sent");
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.select({ ios: "padding", default: undefined })}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView type={Platform.OS === "web" ? "backgroundElement" : undefined} style={styles.card}>
          <ThemedText type="smallBold" themeColor="tint" style={styles.brand}>
            BernyTrack
          </ThemedText>

          {step === "email" && (
            <>
              <ThemedText type="title" style={styles.title}>
                Reset password
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                Enter the email on your account and we&apos;ll send a password
                reset link.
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
                {resetError ? (
                  <ThemedText themeColor="danger" type="small">
                    {resetError}
                  </ThemedText>
                ) : null}
                <PrimaryButton
                  label="Send reset email"
                  loading={loading}
                  onPress={handleSendCode}
                />
                <PrimaryButton
                  label="Back to Sign In"
                  variant="secondary"
                  onPress={() => router.back()}
                />
              </ThemedView>
            </>
          )}

          {step === "sent" && (
            <>
              <ThemedText type="title" style={styles.title}>
                Check your email
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                We sent a password reset link to {email}. Open it to reset your
                password.
              </ThemedText>

              <ThemedView style={styles.form}>
                <PrimaryButton
                  label="Back to Sign In"
                  variant="secondary"
                  onPress={() => router.replace("/sign-in")}
                />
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
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.four,
  },
  card: {
    width: "100%",
    maxWidth: MaxContentWidth / 2,
    gap: Spacing.three,
    // Boxed/elevated only where there's room to float in (web) — full-bleed
    // on a phone so the form still reads as filling the whole screen.
    ...(Platform.OS === "web"
      ? { padding: Spacing.five, borderRadius: Radius.lg, ...Shadows.card }
      : null),
  },
  brand: {
    fontSize: 18,
    textTransform: "uppercase",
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
    alignItems: "center",
    gap: Spacing.two,
  },
  codeDisplay: {
    fontSize: 36,
    letterSpacing: 6,
  },
});
