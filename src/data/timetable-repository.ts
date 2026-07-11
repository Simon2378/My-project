// Read-only access to the timetable (seeded in seed.ts).

import { listCoursesForDepartment } from '@/data/courses-repository';
import { getJSON, StorageKeys } from '@/data/storage';
import { Level, TimetableEntry } from '@/types/models';

export async function listTimetableEntries(): Promise<TimetableEntry[]> {
  return getJSON<TimetableEntry[]>(StorageKeys.timetable, []);
}

// A timetable entry only stores a courseId, not a department/level directly,
// so to filter "show me this department's timetable" we first find which
// courses belong to that department (and level), then keep only the
// timetable rows for those courses.
export async function listTimetableForDepartment(
  departmentId: string,
  level?: Level,
): Promise<TimetableEntry[]> {
  const [entries, courses] = await Promise.all([
    listTimetableEntries(),
    listCoursesForDepartment(departmentId, level),
  ]);
  const courseIds = new Set(courses.map((course) => course.id));
  return entries.filter((entry) => courseIds.has(entry.courseId));
}
