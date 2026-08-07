// Confirms the device is physically near ATTENDANCE_LOCATION before
// attendance is allowed to be marked present. Called right before
// recordAttendance() in student-scan-screen.tsx — if this fails, the
// attendance record never gets created, no matter how valid the two QR
// scans were.

import * as Location from "expo-location";

import {
  ATTENDANCE_LOCATION,
  ATTENDANCE_RADIUS_METERS,
} from "@/constants/location";
import { distanceInMeters } from "@/data/geo";

export type LocationCheckResult =
  | { ok: true; distanceMeters: number; accuracyMeters: number }
  | {
      ok: false;
      reason:
        | "permission-denied"
        | "services-disabled"
        | "mocked"
        | "low-accuracy"
        | "unstable"
        | "too-far";
      distanceMeters?: number;
      accuracyMeters?: number;
    };

export async function checkAttendanceLocation(): Promise<LocationCheckResult> {
  // Temporary development override: set to true while testing from home, then
  // switch back to false before shipping or using the real attendance flow.
  const ALLOW_TESTING_WITHOUT_LOCATION = true;
  if (ALLOW_TESTING_WITHOUT_LOCATION) {
    return { ok: true, distanceMeters: 0, accuracyMeters: 0 };
  }

  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!servicesEnabled) {
    return { ok: false, reason: "services-disabled" };
  }

  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") {
    return { ok: false, reason: "permission-denied" };
  }

  const mockCheck = (
    Location as typeof Location & {
      isMockingEnabledAsync?: () => Promise<boolean>;
    }
  ).isMockingEnabledAsync;
  if (mockCheck) {
    const isMockingEnabled = await mockCheck();
    if (isMockingEnabled) {
      return { ok: false, reason: "mocked" };
    }
  }

  const positions = [] as Array<{
    latitude: number;
    longitude: number;
    accuracy?: number;
  }>;
  for (let index = 0; index < 2; index += 1) {
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    const accuracyMeters = position.coords.accuracy ?? 0;
    if (accuracyMeters > 40) {
      return { ok: false, reason: "low-accuracy", accuracyMeters };
    }

    positions.push({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: accuracyMeters,
    });

    if (index === 0) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  const first = positions[0];
  const second = positions[1];
  const driftMeters = distanceInMeters(first, second);
  if (driftMeters > 30) {
    return { ok: false, reason: "unstable", distanceMeters: driftMeters };
  }

  const distanceMeters = distanceInMeters(
    { latitude: second.latitude, longitude: second.longitude },
    ATTENDANCE_LOCATION,
  );

  if (distanceMeters > ATTENDANCE_RADIUS_METERS) {
    return {
      ok: false,
      reason: "too-far",
      distanceMeters,
      accuracyMeters: second.accuracy ?? 0,
    };
  }

  return { ok: true, distanceMeters, accuracyMeters: second.accuracy ?? 0 };
}
