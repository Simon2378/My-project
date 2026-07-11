// Generates a unique-enough id for new records (accounts, sessions,
// attendance records, etc.) without needing a real database to hand one out.
// Format: "prefix-<timestamp in base36>-<random chars>", e.g. "session-m3k2j1-a9f2x1".
export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
