// The login screen — first thing a returning user sees. On success,
// signIn() (from AuthContext) sets the logged-in user, and the root
// layout's <Stack.Protected> automatically swaps to the main app; there's
// no explicit "navigate to home" call needed here.

import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { FormField } from '@/components/form-field';
import { PrimaryButton } from '@/components/primary-button';
import { SocialSignInButton } from '@/components/social-sign-in-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Radius, Shadows, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';

export default function SignInScreen() {
  const { signIn } = useAuth();
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false); // shows a spinner on the button while signIn() runs

  async function handleSignIn() {
    setError(null);
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      // No navigation call here on purpose — see the comment at the top of this file.
    } catch (err) {
      // signIn() throws a plain Error with a friendly message (see
      // verifyCredentials in users-repository.ts) — just show it.
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.select({ ios: 'padding', default: undefined })}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView type={Platform.OS === 'web' ? 'backgroundElement' : undefined} style={styles.card}>
          <ThemedText type="smallBold" themeColor="tint" style={styles.brand}>
            BernyTrack
          </ThemedText>
          <ThemedText type="title" style={styles.title}>
            Welcome back
          </ThemedText>
          <ThemedText themeColor="textSecondary">Sign in to mark and manage attendance.</ThemedText>

          <ThemedView style={styles.form}>
            <FormField
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@gmail.com"
            />
            <FormField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
            />
            <Link href="/forgot-password" style={styles.forgotLink}>
              <ThemedText type="small" themeColor="tint">
                Forgot password?
              </ThemedText>
            </Link>
            {error ? (
              <ThemedText themeColor="danger" type="small">
                {error}
              </ThemedText>
            ) : null}
            <PrimaryButton label="Sign In" loading={loading} onPress={handleSignIn} />
          </ThemedView>

          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
            <ThemedText type="small" themeColor="textSecondary">
              or continue with
            </ThemedText>
            <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
          </View>

          <ThemedView style={styles.socialRow}>
            <SocialSignInButton provider="google" />
            <SocialSignInButton provider="apple" />
          </ThemedView>

          <ThemedView style={styles.footer}>
            <ThemedText type="small" themeColor="textSecondary">
              Don&apos;t have an account?
            </ThemedText>
            <Link href="/sign-up">
              <ThemedText type="linkPrimary" style={styles.footerLink}>
                Sign up
              </ThemedText>
            </Link>
          </ThemedView>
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
    // The boxed/elevated look only makes sense where there's real space
    // around it to float in (a browser window) — on a phone it just eats
    // into the screen and makes the form look small, so native stays
    // full-bleed like before.
    ...(Platform.OS === 'web'
      ? { padding: Spacing.five, borderRadius: Radius.lg, ...Shadows.card }
      : null),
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
  forgotLink: {
    alignSelf: 'flex-end',
    marginTop: -Spacing.two,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  socialRow: {
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: Spacing.three,
  },
  // linkPrimary has a taller lineHeight than the "small" text next to it —
  // match it here so "Sign up" sits on the same line instead of looking pushed down.
  footerLink: {
    lineHeight: 20,
  },
});
