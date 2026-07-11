// Everything related to accounts: creating them (sign up), checking
// credentials (sign in), and looking students up by their student ID
// (used when the Scan screen decodes an ID QR code).

import { createId } from '@/data/id';
import { getJSON, setJSON, StorageKeys } from '@/data/storage';
import { Account, Level, Role, StudentAccount } from '@/types/models';

export async function listAccounts(): Promise<Account[]> {
  return getJSON<Account[]>(StorageKeys.accounts, []);
}

export async function findAccountByEmail(email: string): Promise<Account | undefined> {
  const accounts = await listAccounts();
  // Case-insensitive so "Jane@X.com" and "jane@x.com" are treated as the same account.
  return accounts.find((account) => account.email.toLowerCase() === email.toLowerCase());
}

export async function findAccountById(id: string): Promise<Account | undefined> {
  const accounts = await listAccounts();
  return accounts.find((account) => account.id === id);
}

// Looks up a student by their matric/student ID rather than their account id.
// This is what the Scan screen calls after decoding a student's ID QR code.
export async function findStudentByStudentId(studentId: string): Promise<Account | undefined> {
  const accounts = await listAccounts();
  return accounts.find((account) => account.role === 'student' && account.studentId === studentId);
}

// The full roster of students in a course's department + level — used to
// figure out who to auto-mark absent once a session's 30-minute window
// closes (see markAbsentForSession in attendance-repository.ts).
export async function listStudentsForDepartmentLevel(
  departmentId: string,
  level: Level,
): Promise<StudentAccount[]> {
  const accounts = await listAccounts();
  return accounts.filter(
    (account): account is StudentAccount =>
      account.role === 'student' && account.departmentId === departmentId && account.level === level,
  );
}

// Every student account in the whole school, regardless of department or
// level — used by the lecturer-facing Students directory (any lecturer can
// browse every student, not just their own department's).
export async function listAllStudents(): Promise<StudentAccount[]> {
  const accounts = await listAccounts();
  return accounts.filter((account): account is StudentAccount => account.role === 'student');
}

// Generates a student ID like "2026ACT0007": the current year, the
// department's code, then a 4-digit running number for that year +
// department (so the first Accounting student to sign up this year gets
// 0001, the next gets 0002, and so on). Called by the sign-up screen right
// after email verification, so the ID can be shown to the student before
// their account is actually created — students never type this themselves.
export async function generateStudentId(departmentCode: string): Promise<string> {
  const prefix = `${new Date().getFullYear()}${departmentCode}`;
  const accounts = await listAccounts();
  const countSoFar = accounts.filter(
    (account) => account.role === 'student' && account.studentId.startsWith(prefix),
  ).length;
  const serial = (countSoFar + 1).toString().padStart(4, '0');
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

// NOTE: passwords are stored as plain text in local device storage for this
// dev-only build. Do not reuse this as-is once a real backend/auth is wired up.
export async function signUp(input: SignUpInput): Promise<Account> {
  const existing = await findAccountByEmail(input.email);
  if (existing) {
    throw new Error('An account with this email already exists.');
  }

  const accounts = await listAccounts();
  const base = {
    id: createId('acct'),
    role: input.role,
    fullName: input.fullName.trim(),
    email: input.email.trim(),
    password: input.password,
    departmentId: input.departmentId,
    address: input.address.trim(),
    createdAt: Date.now(),
  };

  // Build the role-specific fields on top of the shared `base` fields.
  // This is also where a student's unique ID (the thing their QR code
  // encodes) gets assigned if one wasn't provided.
  const account: Account =
    input.role === 'student'
      ? { ...base, role: 'student', studentId: input.studentId ?? createId('stu'), level: input.level ?? '200' }
      : { ...base, role: 'lecturer', staffId: input.staffId ?? createId('staff') };

  await setJSON(StorageKeys.accounts, [...accounts, account]);
  return account;
}

// Used by the sign-in screen. Throws a generic "invalid" error either way
// (wrong email or wrong password) so we don't reveal which one was wrong.
export async function verifyCredentials(email: string, password: string): Promise<Account> {
  const account = await findAccountByEmail(email);
  if (!account || account.password !== password) {
    throw new Error('Invalid email or password.');
  }
  return account;
}

// Used by the "Forgot password" flow, after the email code has been
// verified — overwrites the account's password with a new one.
export async function resetPassword(email: string, newPassword: string): Promise<Account> {
  const account = await findAccountByEmail(email);
  if (!account) {
    throw new Error('No account found with that email.');
  }
  return updateAccount(account.id, { password: newPassword });
}

// Used by the Profile screen to save a new photo/address, and by signUp's
// callers indirectly through auth-context. `patch` only needs to contain
// the fields being changed.
export async function updateAccount(id: string, patch: Partial<Account>): Promise<Account> {
  const accounts = await listAccounts();
  const index = accounts.findIndex((account) => account.id === id);
  if (index === -1) {
    throw new Error('Account not found.');
  }
  const updated = { ...accounts[index], ...patch } as Account;
  const next = [...accounts];
  next[index] = updated;
  await setJSON(StorageKeys.accounts, next);
  return updated;
}
