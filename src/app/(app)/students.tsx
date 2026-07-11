// The "Students" tab — lecturers only (see app-tabs.tsx/app-tabs.web.tsx,
// which hide this tab for students). All the actual UI/logic lives in
// src/screens/student-directory-screen.tsx.

import { useAuth } from '@/context/auth-context';

import StudentDirectoryScreen from '@/screens/student-directory-screen';

export default function StudentsScreen() {
  const { user } = useAuth();
  if (!user || user.role !== 'lecturer') return null;
  return <StudentDirectoryScreen />;
}
