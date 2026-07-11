// The single physical location attendance scans are restricted to — HIPS
// (Higher Institute of Professional Studies), Buea, Cameroon. Students
// must be within ATTENDANCE_RADIUS_METERS of this exact point for a scan
// to be approved.
export const ATTENDANCE_LOCATION = {
  latitude: 4.1646771,
  longitude: 9.2763465,
};

// How far (in meters) a student's device can be from ATTENDANCE_LOCATION
// and still count as "there". Wider than GPS's typical 5-30m outdoor
// accuracy so normal drift doesn't reject students who really are on-site.
export const ATTENDANCE_RADIUS_METERS = 150;
