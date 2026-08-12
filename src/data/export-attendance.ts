// Turns an attendance register (course + week columns + per-student cells,
// the same shape attendance-register-screen.tsx already builds for the
// on-screen grid) into a CSV or PDF file and hands it to the OS share sheet
// (native) or triggers a browser download (web). The CSV/HTML building is
// kept separate from the platform I/O so it stays easy to unit-test.

import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";

import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

export type CellValue = "present" | "absent" | "pending";

export type AttendanceExportWeek = {
  label: string; // "W1", "W2", …
  dateLabel: string; // when that session was held
};

export type AttendanceExportStudentRow = {
  studentId: string;
  name: string;
  cells: CellValue[]; // aligned by index to `weeks`
};

export type AttendanceExportInput = {
  courseCode: string;
  courseTitle: string;
  level: string;
  weeks: AttendanceExportWeek[];
  students: AttendanceExportStudentRow[];
};

function cellLabel(value: CellValue): string {
  if (value === "present") return "Present";
  if (value === "absent") return "Absent";
  return "Pending";
}

function courseHeading(input: AttendanceExportInput): string {
  return `${input.courseCode} — ${input.courseTitle} (${input.level} Level)`;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-z0-9-_]+/gi, "-");
}

// Wraps a field in quotes (doubling any inner quotes) only when it actually
// needs it, per RFC 4180 — a comma, quote, or newline inside the value.
function csvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildAttendanceCsv(input: AttendanceExportInput): string {
  const metaLines = [
    csvField(`Course: ${courseHeading(input)}`),
    csvField(`Generated: ${new Date().toLocaleString()}`),
    "",
  ];

  const header = [
    "Student ID",
    "Student Name",
    ...input.weeks.map((week) => `${week.label} (${week.dateLabel})`),
  ];

  const rows = input.students.map((student) =>
    [student.studentId, student.name, ...student.cells.map(cellLabel)]
      .map(csvField)
      .join(","),
  );

  return [...metaLines, header.map(csvField).join(","), ...rows].join("\r\n");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cellSymbol(value: CellValue): string {
  if (value === "present") return "&#10003;";
  if (value === "absent") return "&#10007;";
  return "&ndash;";
}

export function buildAttendanceHtml(input: AttendanceExportInput): string {
  const headerCells = input.weeks
    .map(
      (week) =>
        `<th>${escapeHtml(week.label)}<br/><span class="muted">${escapeHtml(week.dateLabel)}</span></th>`,
    )
    .join("");

  const bodyRows = input.students
    .map((student) => {
      const cells = student.cells
        .map((cell) => `<td class="cell ${cell}">${cellSymbol(cell)}</td>`)
        .join("");
      return `<tr><td class="name">${escapeHtml(student.name)}<br/><span class="muted">${escapeHtml(student.studentId)}</span></td>${cells}</tr>`;
    })
    .join("");

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: -apple-system, Helvetica, Arial, sans-serif; padding: 24px; color: #1a1a1a; }
      h1 { font-size: 20px; margin: 0 0 4px; }
      .subtitle { color: #555; font-size: 12px; margin-bottom: 16px; }
      table { border-collapse: collapse; width: 100%; }
      th, td { border: 1px solid #ddd; padding: 6px 8px; font-size: 11px; text-align: center; }
      th { background: #f2f2f2; }
      td.name { text-align: left; white-space: nowrap; }
      .muted { color: #888; font-size: 10px; }
      td.present { color: #1a7f37; font-weight: bold; }
      td.absent { color: #c53030; font-weight: bold; }
      td.pending { color: #888; }
    </style>
  </head>
  <body>
    <h1>Attendance Register</h1>
    <div class="subtitle">
      ${escapeHtml(courseHeading(input))}<br/>
      Generated ${escapeHtml(new Date().toLocaleString())}
    </div>
    <table>
      <thead><tr><th>Student</th>${headerCells}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
  </body>
</html>`;
}

// Only relevant on web: triggers a normal browser file download via a
// throwaway anchor element, since there's no OS share sheet there.
function downloadOnWeb(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function shareFile(
  file: File,
  mimeType: string,
  dialogTitle: string,
): Promise<void> {
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Sharing is not available on this device.");
  }
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle });
}

export async function exportAttendanceCsv(
  input: AttendanceExportInput,
): Promise<void> {
  const csv = buildAttendanceCsv(input);
  const fileName = `${sanitizeFileName(input.courseCode)}-attendance-register.csv`;

  if (Platform.OS === "web") {
    downloadOnWeb(csv, fileName, "text/csv;charset=utf-8;");
    return;
  }

  const file = new File(Paths.cache, fileName);
  file.write(csv);
  await shareFile(file, "text/csv", fileName);
}

export async function exportAttendancePdf(
  input: AttendanceExportInput,
): Promise<void> {
  const html = buildAttendanceHtml(input);

  if (Platform.OS === "web") {
    // expo-print has no direct-to-file API on web; printAsync opens the
    // browser's print dialog, where "Save as PDF" is one of the printers.
    await Print.printAsync({ html });
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const fileName = `${sanitizeFileName(input.courseCode)}-attendance-register.pdf`;
  await shareFile(new File(uri), "application/pdf", fileName);
}
