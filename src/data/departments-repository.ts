// Read-only access to the departments list (departments are only ever
// created via seed.ts for now — there's no "create department" screen).

import { getJSON, StorageKeys } from '@/data/storage';
import { Department } from '@/types/models';

export async function listDepartments(): Promise<Department[]> {
  return getJSON<Department[]>(StorageKeys.departments, []);
}

export async function findDepartment(id: string): Promise<Department | undefined> {
  const departments = await listDepartments();
  return departments.find((department) => department.id === id);
}
