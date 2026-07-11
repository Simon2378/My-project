// Turns a timestamp (milliseconds, like AttendanceRecord.scannedAt) into a
// clear, unambiguous string — e.g. "4 Jul 2026, 3:42 PM". Built by hand
// instead of using Date.toLocaleString()/Intl so the format is identical
// and unambiguous everywhere (web/iOS/Android), rather than depending on
// device locale settings or Hermes' Intl support.

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDateTime(timestampMs: number): string {
  const date = new Date(timestampMs);
  const day = date.getDate();
  const month = MONTH_NAMES[date.getMonth()];
  const year = date.getFullYear();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const hour24 = date.getHours();
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${day} ${month} ${year}, ${hour12}:${minutes} ${period}`;
}
