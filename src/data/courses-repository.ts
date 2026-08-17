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
  };
}

export async function listCourses(): Promise<Course[]> {
  const { data, error } = await supabase.from("courses").select("*");
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapCourseRow);
}

// Only the courses this specific lecturer is actually assigned to teach
// (courses.lecturer_id) -- used for the lecturer's own Timetable/Home view,
// as opposed to listCoursesForDepartment below, which intentionally casts
// a wider net for the course picker on the Session/Register screens.
export async function listCoursesTaughtByLecturer(
  lecturerId: string,
): Promise<Course[]> {
  const { data, error } = await supabase
    .from("courses")
    .select("*")
    .eq("lecturer_id", lecturerId);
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
// the courses relevant to a user. For lecturers, this should return the full
// set of courses they can manage, including shared/general classes across
// departments and levels.
//
// Runs as two separate parameterized queries (department match, and any
// course with a lecturer assigned) merged client-side, rather than building
// a single `.or("department_id.eq.<value>,...")` filter string — PostgREST
// parses that string as its own mini query language, so interpolating a
// value into it directly is the filter-string equivalent of concatenating
// SQL: a value containing a comma or `.` could add or rewrite conditions.
export async function listCoursesForDepartment(
  departmentId: string,
  level?: Level,
): Promise<Course[]> {
  if (!departmentId) {
    let query = supabase.from("courses").select("*");
    if (level) query = query.eq("level", level);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapCourseRow);
  }

  let departmentQuery = supabase
    .from("courses")
    .select("*")
    .eq("department_id", departmentId);
  let assignedQuery = supabase
    .from("courses")
    .select("*")
    .not("lecturer_id", "is", null);

  if (level) {
    departmentQuery = departmentQuery.eq("level", level);
    assignedQuery = assignedQuery.eq("level", level);
  }

  const [
    { data: departmentData, error: departmentError },
    { data: assignedData, error: assignedError },
  ] = await Promise.all([departmentQuery, assignedQuery]);

  if (departmentError) throw new Error(departmentError.message);
  if (assignedError) throw new Error(assignedError.message);

  const byId = new Map<string, ReturnType<typeof mapCourseRow>>();
  for (const row of [...(departmentData ?? []), ...(assignedData ?? [])]) {
    const course = mapCourseRow(row);
    byId.set(course.id, course);
  }
  return Array.from(byId.values());
}
