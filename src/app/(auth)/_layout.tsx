// Layout for everything in the "logged out" part of the app. Just a plain
// stack with no header — sign-in and sign-up can link back and forth to
// each other (see the "Sign up" / "Sign in" links at the bottom of each screen).
// `initialRouteName="sign-in"` makes sure logging out always lands back on
// the sign-in screen rather than wherever you last were.

import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack initialRouteName="sign-in" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
      <Stack.Screen name="forgot-password" />
    </Stack>
  );
}
