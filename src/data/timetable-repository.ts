// Read-only access to the timetable stored in Supabase.

import {
  listCoursesForDepartment,
  listCoursesTaughtByLecturer,
} from "@/data/courses-repository";
import { supabase } from "@/types/lib/supabase";
import { Level, TimetableEntry } from "@/types/models";

function mapTimetableRow(row: any): TimetableEntry {
  return {
    id: row.id,
    courseId: row.course_id ?? row.courseId,
    day: row.day,
    startTime: row.start_time ?? row.startTime,
    endTime: row.end_time ?? row.endTime,
    venue: row.venue,
    lecturer: row.lecturer,
  };
}

export async function listTimetableEntries(): Promise<TimetableEntry[]> {
  const { data, error } = await supabase.from("timetable_entries").select("*");
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapTimetableRow);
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

// A lecturer's own timetable: only the classes for courses they're
// actually assigned to teach, not their whole department's schedule.
export async function listTimetableForLecturer(
  lecturerId: string,
): Promise<TimetableEntry[]> {
  const [entries, courses] = await Promise.all([
    listTimetableEntries(),
    listCoursesTaughtByLecturer(lecturerId),
  ]);
  const courseIds = new Set(courses.map((course) => course.id));
  return entries.filter((entry) => courseIds.has(entry.courseId));
}
