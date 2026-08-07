// Read-only access to the departments list stored in Supabase.

import { seedDepartments } from "@/data/seed";
import { supabase } from "@/types/lib/supabase";
import { Department } from "@/types/models";

export async function listDepartments(): Promise<Department[]> {
  try {
    const { data, error } = await supabase.from("departments").select("*");
    if (error) {
      console.warn(
        "Supabase department query failed, using local seed fallback:",
        error.message,
      );
      return seedDepartments;
    }
    const rows = (data ?? []) as Department[];
    return rows.length > 0 ? rows : seedDepartments;
  } catch (err) {
    console.warn(
      "Unable to fetch departments from Supabase, using local seed fallback:",
      err,
    );
    return seedDepartments;
  }
}

export async function findDepartment(
  id: string,
): Promise<Department | undefined> {
  try {
    const { data, error } = await supabase
      .from("departments")
      .select("*")
      .eq("id", id)
      .limit(1)
      .single();
    if (error && error.code !== "PGRST116") {
      console.warn(
        "Supabase findDepartment failed, using local seed fallback:",
        error.message,
      );
      return seedDepartments.find((department) => department.id === id);
    }
    return data
      ? (data as Department)
      : seedDepartments.find((department) => department.id === id);
  } catch (err) {
    console.warn(
      "Unable to resolve department by id, using local seed fallback:",
      err,
    );
    return seedDepartments.find((department) => department.id === id);
  }
}
