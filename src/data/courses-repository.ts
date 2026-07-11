// Read-only access to the courses list (seeded in seed.ts).

import { getJSON, StorageKeys } from '@/data/storage';
import { Course, Level } from '@/types/models';

export async function listCourses(): Promise<Course[]> {
  return getJSON<Course[]>(StorageKeys.courses, []);
}

export async function findCourse(id: string): Promise<Course | undefined> {
  const courses = await listCourses();
  return courses.find((course) => course.id === id);
}

// Used on the Home/Timetable/Session screens to narrow courses down to
// "just this department" (lecturers) or "this department at this level" (students).
// `level` is optional so lecturers can see every level in their department.
export async function listCoursesForDepartment(departmentId: string, level?: Level): Promise<Course[]> {
  const courses = await listCourses();
  return courses.filter(
    (course) => course.departmentId === departmentId && (!level || course.level === level),
  );
}
