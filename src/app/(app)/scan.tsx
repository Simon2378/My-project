// This is the 3rd tab (labelled "Scan" for students, "Session" for
// lecturers in app-tabs.tsx). One route file, but it shows a completely
// different screen depending who's logged in — the actual UI/logic for
// each role lives in src/screens/ instead of here, since they're big
// enough to deserve their own files.

import { useAuth } from '@/context/auth-context';

import LecturerSessionScreen from '@/screens/lecturer-session-screen';
import StudentScanScreen from '@/screens/student-scan-screen';

export default function ScanScreen() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === 'lecturer' ? <LecturerSessionScreen /> : <StudentScanScreen />;
}
