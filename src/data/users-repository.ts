// Everything related to accounts: creating them (sign up), checking
// credentials (sign in), and looking students up by their student ID
// (used when the Scan screen decodes an ID QR code).

import { createId } from "@/data/id";
import { supabase } from "@/types/lib/supabase";
import { Account, Level, Role, StudentAccount } from "@/types/models";

type ProfileRow = {
  id: string;
  role: Role;
  full_name: string;
  email: string;
  password?: string | null;
  department_id: string;
  address: string;
  profile_image_uri?: string | null;
  student_id?: string | null;
  level?: Level | null;
  staff_id?: string | null;
  created_at: string;
};

function mapProfileRow(row: ProfileRow): Account {
  const base = {
    id: row.id,
    role: row.role,
    fullName: row.full_name,
    email: row.email,
    password: row.password ?? "",
    departmentId: row.department_id,
    address: row.address,
    profileImageUri: row.profile_image_uri ?? undefined,
    createdAt: Date.parse(row.created_at),
  };

  if (row.role === "student") {
    return {
      ...base,
      role: "student",
      studentId: row.student_id ?? "",
      level: row.level ?? "200",
    };
  }

  return {
    ...base,
    role: "lecturer",
    staffId: row.staff_id ?? "",
  };
}

function compactRecord(record: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== undefined),
  );
}

function profilePatchToRow(patch: Partial<Account>) {
  return {
    full_name: patch.fullName,
    email: patch.email?.trim().toLowerCase(),
    password: patch.password,
    department_id: patch.departmentId,
    address: patch.address,
    profile_image_uri: patch.profileImageUri ?? null,
    student_id: "studentId" in patch ? patch.studentId : undefined,
    level: "level" in patch ? patch.level : undefined,
    staff_id: "staffId" in patch ? patch.staffId : undefined,
  };
}

export async function listAccounts(): Promise<Account[]> {
  const { data, error } = await supabase.from("profiles").select("*");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapProfileRow(row as ProfileRow));
}

export async function findAccountById(
  id: string,
): Promise<Account | undefined> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .limit(1)
    .single();
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  return data ? mapProfileRow(data as ProfileRow) : undefined;
}

// Looks up a student by their matric/student ID rather than their account id.
// This is what the Scan screen calls after decoding a student's ID QR code.
export async function findStudentByStudentId(
  studentId: string,
): Promise<Account | undefined> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("student_id", studentId)
    .limit(1)
    .single();
  if (error && error.code !== "PGRST116") throw new Error(error.message);
  return data ? mapProfileRow(data as ProfileRow) : undefined;
}

// Returns the student roster for a given course context. For general/shared
// courses we want to show every student at the selected level, regardless of
// the department of the lecturer account, so one lecturer can manage one list.
export async function listStudentsForDepartmentLevel(
  departmentId: string,
  level: Level,
): Promise<StudentAccount[]> {
  const baseQuery = supabase.from("profiles").select("*").eq("role", "student");

  const [
    { data: levelData, error: levelError },
    { data: departmentData, error: departmentError },
  ] = await Promise.all([
    baseQuery.eq("level", level),
    baseQuery.eq("department_id", departmentId),
  ]);

  if (levelError) throw new Error(levelError.message);
  if (departmentError) throw new Error(departmentError.message);

  const students = (levelData ?? [])
    .map((row) => mapProfileRow(row as ProfileRow))
    .filter((account): account is StudentAccount => account.role === "student");

  if (students.length > 0) return students;

  const fallbackStudents = (departmentData ?? [])
    .map((row) => mapProfileRow(row as ProfileRow))
    .filter((account): account is StudentAccount => account.role === "student");

  if (fallbackStudents.length > 0) return fallbackStudents;

  return listAllStudents();
}

// Queries every student row with no department/level filter of its own —
// but what actually comes back is scoped by the "profiles readable by the
// right person" RLS policy in schema.sql, which only lets a lecturer see
// students in a department + level they're actually assigned to teach
// (via courses.lecturer_id). So despite the unfiltered query here, this
// naturally returns only "their" students, not the whole school.
export async function listAllStudents(): Promise<StudentAccount[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("role", "student");
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((row) => mapProfileRow(row as ProfileRow))
    .filter((account): account is StudentAccount => account.role === "student");
}

// Generates a student ID like "2026ACT0007": the current year, the
// department's code, then a 4-digit running number for that year +
// department (so the first Accounting student to sign up this year gets
// 0001, the next gets 0002, and so on). Called by the sign-up screen right
// after email verification, so the ID can be shown to the student before
// their account is actually created — students never type this themselves.
export async function generateStudentId(
  departmentCode: string,
): Promise<string> {
  const prefix = `${new Date().getFullYear()}${departmentCode}`;
  // Escape LIKE/ILIKE wildcards (`%`, `_`) before they go into a pattern —
  // otherwise a department code containing one could match unintended rows
  // instead of being treated as a literal character.
  const escapedPrefix = prefix.replace(/[%_\\]/g, (match) => `\\${match}`);
  const { count, error } = await supabase
    .from("profiles")
    .select("student_id", { count: "exact", head: true })
    .eq("role", "student")
    .ilike("student_id", `${escapedPrefix}%`);
  if (error) throw new Error(error.message);
  const countSoFar = count ?? 0;
  const serial = (countSoFar + 1).toString().padStart(4, "0");
  return `${prefix}${serial}`;
}

// Everything the sign-up form collects. `level`/`studentId` only apply to
// students; `staffId` only applies to lecturers — see signUp() below for
// how they get assigned based on `role`.
export type SignUpInput = {
  role: Role;
  fullName: string;
  email: string;
  password: string;
  departmentId: string;
  address: string;
  studentId?: string;
  level?: Level;
  staffId?: string;
};

// NOTE: passwords are stored as plain text in this development app.
// Do not reuse this as-is in production.
export async function signUp(input: SignUpInput): Promise<Account> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: input.password,
  });

  if (signUpError) {
    throw new Error(signUpError.message);
  }

  const userId = signUpData.user?.id;
  if (!userId) {
    throw new Error("Unable to create authentication user.");
  }

  const profileRow = {
    id: userId,
    role: input.role,
    full_name: input.fullName.trim(),
    email: normalizedEmail,
    department_id: input.departmentId,
    address: input.address.trim(),
    profile_image_uri: null,
    student_id:
      input.role === "student" ? (input.studentId ?? createId("stu")) : null,
    level: input.role === "student" ? (input.level ?? "200") : null,
    staff_id:
      input.role === "lecturer" ? (input.staffId ?? createId("staff")) : null,
    created_at: new Date().toISOString(),
  };

  const createdProfile = await createProfile(profileRow);
  return createdProfile;
}

async function createProfile(profileRow: ProfileRow): Promise<Account> {
  const { data, error } = await supabase.rpc("create_user_profile", {
    p_id: profileRow.id,
    p_role: profileRow.role,
    p_full_name: profileRow.full_name,
    p_email: profileRow.email,
    p_department_id: profileRow.department_id,
    p_address: profileRow.address,
    p_profile_image_uri: profileRow.profile_image_uri,
    p_student_id: profileRow.student_id,
    p_level: profileRow.level,
    p_staff_id: profileRow.staff_id,
  });

  if (error) {
    throw new Error(error.message);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    throw new Error("Unable to create user profile.");
  }

  return mapProfileRow(row as ProfileRow);
}

export async function verifyCredentials(
  email: string,
  password: string,
): Promise<Account> {
  const normalizedEmail = email.trim().toLowerCase();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) {
    // Logged (not shown to the user) so the real reason is visible in the
    // Metro/browser console while debugging — the UI message stays generic.
    console.warn("Supabase sign-in error:", error.status, error.message);
    // Surfaced separately from a wrong password: this doesn't confirm
    // whether the password itself was right, only that Supabase has
    // already rejected the attempt for a different, actionable reason —
    // so it's safe to be specific here without reintroducing a way to
    // probe which emails exist.
    if (error.message.toLowerCase().includes("email not confirmed")) {
      throw new Error(
        "Please confirm your email first — check your inbox (and spam folder) for the confirmation link we sent when you signed up.",
      );
    }
    throw new Error("Invalid email or password.");
  }

  if (!data?.user?.id) {
    throw new Error("Invalid email or password.");
  }

  const account = await findAccountById(data.user.id);
  if (!account) {
    throw new Error("Invalid email or password.");
  }

  return account;
}

// Sends a real password reset email through Supabase Auth.
export async function resetPassword(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail);
  if (error) {
    throw new Error(error.message);
  }
}

// Used by the Profile screen to save a new photo/address, and by signUp's
// callers indirectly through auth-context. `patch` only needs to contain
// the fields being changed.
export async function updateAccount(
  id: string,
  patch: Partial<Account>,
): Promise<Account> {
  const rowPatch = compactRecord(profilePatchToRow(patch));
  const { data, error } = await supabase
    .from("profiles")
    .update(rowPatch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return mapProfileRow(data as ProfileRow);
}
