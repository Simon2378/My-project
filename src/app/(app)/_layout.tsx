// Layout for everything in the "logged in" part of the app. Just renders
// the tab bar (AppTabs picks the mobile bottom-bar or web top-bar version
// automatically) — the tabs themselves point at the sibling files in this
// same (app) folder: index.tsx, timetable.tsx, scan.tsx, profile.tsx.

import AppTabs from '@/components/app-tabs';

export default function AppLayout() {
  return <AppTabs />;
}
