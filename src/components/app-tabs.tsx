// The bottom tab bar shown on iOS/Android (mobile), like TikTok/Instagram's
// bottom icons. This file only runs on native — app-tabs.web.tsx is the
// version used on web instead (same idea, different look). Which one
// loads is decided automatically by the ".web.tsx" filename suffix.
//
// `name="index"` / `name="timetable"` / etc. must match the actual file
// names in src/app/(app)/ — that's how a tab knows which screen to show.

import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';

export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'unspecified' ? 'light' : scheme];
  const { user } = useAuth();
  // The 3rd tab is the same screen file (scan.tsx) for both roles, but
  // labelled differently — students "Scan" attendance, lecturers "Session".
  const isLecturer = user?.role === 'lecturer';

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        {/* sf = SF Symbol name (iOS), md = Material Symbol name (Android/web) */}
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="timetable">
        <NativeTabs.Trigger.Label>Timetable</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="scan">
        <NativeTabs.Trigger.Label>{isLecturer ? 'Session' : 'Scan'}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="qrcode.viewfinder" md="qr_code_scanner" />
      </NativeTabs.Trigger>

      {/* The weekly present/absent grid — same view for both roles, read-only for everyone */}
      <NativeTabs.Trigger name="register">
        <NativeTabs.Trigger.Label>Register</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="list.clipboard" md="assignment" />
      </NativeTabs.Trigger>

      {/* Lecturer-only: every student in the school, not just their own department */}
      {isLecturer && (
        <NativeTabs.Trigger name="students">
          <NativeTabs.Trigger.Label>Students</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="person.3" md="people" />
        </NativeTabs.Trigger>
      )}

      {/* Profile is last on purpose — matches "last icon shows profile" from the brief */}
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
