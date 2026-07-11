// Thin helper around AsyncStorage (the on-device key-value store).
// Everything the app persists — accounts, courses, sessions, attendance —
// goes through getJSON/setJSON so we don't repeat JSON.parse/stringify everywhere.
//
// NOTE: this is local-device storage only. There's no server involved yet —
// when a real backend/database is added later, these functions are the
// only place that needs to change; the rest of the app just calls the
// repository functions in this folder.

import AsyncStorage from '@react-native-async-storage/async-storage';

// One key per "table". Keeping them in one place avoids typos like
// 'attendance/accounts' vs 'attendence/accounts' scattered around the app.
export const StorageKeys = {
  accounts: 'attendance/accounts',
  courses: 'attendance/courses',
  departments: 'attendance/departments',
  timetable: 'attendance/timetable',
  sessions: 'attendance/sessions',
  records: 'attendance/records',
  currentUserId: 'attendance/current-user-id', // whoever is currently logged in
  seeded: 'attendance/seeded', // flag: have we already written the sample data once?
} as const;

// Reads and parses whatever is stored at `key`. If nothing is stored yet
// (first run) or the JSON is somehow corrupt, returns `fallback` instead
// of throwing.
export async function getJSON<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Stringifies `value` and writes it under `key`.
export async function setJSON<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function removeKey(key: string): Promise<void> {
  await AsyncStorage.removeItem(key);
}
