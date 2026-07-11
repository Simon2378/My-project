// The "Register" tab — visible to both roles (see
// app-tabs.tsx/app-tabs.web.tsx). All the actual UI/logic lives in
// src/screens/attendance-register-screen.tsx.

import { useAuth } from '@/context/auth-context';

import AttendanceRegisterScreen from '@/screens/attendance-register-screen';

export default function RegisterScreen() {
  const { user } = useAuth();
  if (!user) return null;
  return <AttendanceRegisterScreen />;
}
