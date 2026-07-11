// "Continue with Google" / "Continue with Apple" buttons for the sign-in
// screen. These are UI-only placeholders for now — tapping one shows an
// explanatory alert instead of actually signing anyone in.
//
// To make these real later:
//   - Google needs a Google Cloud Console OAuth client ID, wired up with
//     `expo-auth-session` (or `@react-native-google-signin/google-signin`
//     for a native button).
//   - Apple needs the "Sign in with Apple" capability enabled on a paid
//     Apple Developer account, wired up with `expo-apple-authentication`
//     (only works in a custom dev build, not in Expo Go).
// Once either is ready, swap this button's onPress for the real sign-in
// call and pass the result into useAuth()'s signIn/signUp.

import { Alert, Pressable, StyleSheet } from 'react-native';

import { AppleLogo, GoogleLogo } from '@/components/brand-logos';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type SocialSignInButtonProps = {
  provider: 'google' | 'apple';
};

export function SocialSignInButton({ provider }: SocialSignInButtonProps) {
  const theme = useTheme();
  const isApple = provider === 'apple';
  const label = isApple ? 'Continue with Apple' : 'Continue with Google';

  function handlePress() {
    Alert.alert(
      `${isApple ? 'Apple' : 'Google'} sign-in not set up yet`,
      isApple
        ? 'This needs the "Sign in with Apple" capability on a paid Apple Developer account, wired up with expo-apple-authentication.'
        : 'This needs a Google OAuth client ID from Google Cloud Console, wired up with expo-auth-session.',
    );
  }

  // Apple's own guidelines specify a plain black (or white) button rather
  // than following the app's theme — Google's button stays theme-matched
  // (light card in light mode, dark card in dark mode) with a bordered
  // outline, which is the more common "Sign in with Google" button style.
  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.button,
        isApple
          ? { backgroundColor: '#000000' }
          : { backgroundColor: theme.backgroundElement, borderWidth: 1, borderColor: theme.border },
        { opacity: pressed ? 0.7 : 1 },
      ]}>
      {isApple ? <AppleLogo size={18} color="#ffffff" /> : <GoogleLogo size={18} />}
      <ThemedText type="smallBold" style={isApple ? styles.appleLabel : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.two,
    paddingVertical: Spacing.three,
  },
  appleLabel: {
    color: '#ffffff',
  },
});
