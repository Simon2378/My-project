// Confirms the device is physically near ATTENDANCE_LOCATION before
// attendance is allowed to be marked present. Called right before
// recordAttendance() in student-scan-screen.tsx — if this fails, the
// attendance record never gets created, no matter how valid the two QR
// scans were.

import * as Location from 'expo-location';

import { ATTENDANCE_LOCATION, ATTENDANCE_RADIUS_METERS } from '@/constants/location';
import { distanceInMeters } from '@/data/geo';

export type LocationCheckResult =
  | { ok: true }
  | { ok: false; reason: 'permission-denied' | 'too-far'; distanceMeters?: number };

export async function checkAttendanceLocation(): Promise<LocationCheckResult> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    return { ok: false, reason: 'permission-denied' };
  }

  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const distanceMeters = distanceInMeters(
    { latitude: position.coords.latitude, longitude: position.coords.longitude },
    ATTENDANCE_LOCATION,
  );

  if (distanceMeters > ATTENDANCE_RADIUS_METERS) {
    return { ok: false, reason: 'too-far', distanceMeters };
  }
  return { ok: true };
}
