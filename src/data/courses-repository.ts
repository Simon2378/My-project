// Read-only access to the courses list stored in Supabase.

import { supabase } from "@/types/lib/supabase";
import { Course, Level } from "@/types/models";

function mapCourseRow(row: any): Course {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    departmentId: row.department_id ?? row.departmentId,
    level: row.level,
    lecturerId: row.lecturer_id ?? row.lecturerId,
    courseQrCode: row.course_qr_code ?? row.courseQrCode,
  };
}

export async function listCourses(): Promise<Course[]> {
  const { data, error } = await supabase.from("courses").select("*");
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapCourseRow);
}

export async function findCourse(id: string): Promise<Course | undefined> {
  const { data, error } = await supabase
    .from("courses")
    .select("*")
    .eq("id", id)
    .limit(1)
    .single();
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  return data ? mapCourseRow(data) : undefined;
}

// Used on the Home/Timetable/Session screens to narrow courses down to
// "just this department" (lecturers) or "this department at this level" (students).
// `level` is optional so lecturers can see every level in their department.
export async function listCoursesForDepartment(
  departmentId: string,
  level?: Level,
): Promise<Course[]> {
  let query = supabase
    .from("courses")
    .select("*")
    .eq("department_id", departmentId);
  if (level) {
    query = query.eq("level", level);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapCourseRow);
}
