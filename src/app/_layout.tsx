// This is the very first file that runs when the app starts (expo-router
// treats app/_layout.tsx as the root of every screen). Its only job is to
// decide: show the sign-in/sign-up screens, or show the main app?
//
// That decision is made by <Stack.Protected guard={...}> below — whichever
// guard is true gets shown. Since `user` comes from AuthProvider, signing
// in/out anywhere in the app automatically flips which screens are visible,
// with no manual navigation code needed.

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider, useAuth } from '@/context/auth-context';

// Keep the native splash screen visible until we're ready to hand off to
// AnimatedSplashOverlay below (which then fades it out itself).
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    // ThemeProvider only affects built-in navigation chrome (header colors
    // etc.) — our own light/dark colors come from constants/theme.ts instead.
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {/* AuthProvider has to wrap RootNavigator so RootNavigator can call useAuth() */}
      <AuthProvider>
        <AnimatedSplashOverlay />
        <RootNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}

// Picks which group of screens to show based on login state.
function RootNavigator() {
  const { user, isLoading } = useAuth();

  // Still checking AsyncStorage for a saved session — render nothing rather
  // than flash the sign-in screen for a split second before we know.
  if (isLoading) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* No user logged in -> show src/app/(auth)/ (sign-in, sign-up) */}
      <Stack.Protected guard={!user}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      {/* User logged in -> show src/app/(app)/ (the tab bar + all the main screens) */}
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
    </Stack>
  );
}
