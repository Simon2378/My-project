// Real departments/courses/timetable, taken from the timetable sheets
// supplied for each program. Each program's timetable was only provided
// for one level so far (Accounting=200, HRM=300, Logistics & Transport=400,
// Software Engineering=400) — add more TimetableEntry/Course rows here as
// timetables for the other levels come in; nothing else in the app needs
// to change, the Home/Timetable/Session screens all read from here.
//
// Bump SEED_VERSION whenever this file's data changes — that's what makes
// ensureSeeded() below overwrite the previously-seeded departments/courses/
// timetable on next app launch instead of leaving stale data in place.
// (Accounts/sessions/attendance records are never touched by this.)

import { Course, Department, TimetableEntry } from "@/types/models";

const SEED_VERSION = 2;

export const seedDepartments: Department[] = [
  { id: "dept-act", name: "Accounting", code: "ACT" },
  { id: "dept-hrm", name: "Human Resources Management", code: "HRM" },
  { id: "dept-lot", name: "Logistics and Transport Management", code: "LOT" },
  { id: "dept-csc", name: "Software Engineering", code: "CSC" },
];

// A few courses (Entrepreneurship, Sports, Cameroon Business Environment)
// are shared across every program at the same day/time — since a Course
// here can only belong to one department + level, each program gets its
// own copy of these so it shows up correctly on that program's timetable.
const courses: Course[] = [
  // Accounting (ACT) — 200 Level
  {
    id: "course-act-bmg406",
    code: "BMG406",
    title: "Entrepreneurship",
    departmentId: "dept-act",
    level: "200",
  },
  {
    id: "course-act-spt100",
    code: "SPT100",
    title: "Sports",
    departmentId: "dept-act",
    level: "200",
  },
  {
    id: "course-act-bmg410",
    code: "BMG410",
    title: "Cameroon Business Environment",
    departmentId: "dept-act",
    level: "200",
  },
  {
    id: "course-act-bat404",
    code: "BAT404",
    title: "Management Accounting",
    departmentId: "dept-act",
    level: "200",
  },
  {
    id: "course-act-bat402",
    code: "BAT402",
    title: "Tax Accounting",
    departmentId: "dept-act",
    level: "200",
  },

  // Human Resources Management (HRM) — 300 Level
  {
    id: "course-hrm-hrm402",
    code: "HRM402",
    title: "Managing Change",
    departmentId: "dept-hrm",
    level: "300",
  },
  {
    id: "course-hrm-bmg406",
    code: "BMG406",
    title: "Entrepreneurship",
    departmentId: "dept-hrm",
    level: "300",
  },
  {
    id: "course-hrm-spt100",
    code: "SPT100",
    title: "Sports",
    departmentId: "dept-hrm",
    level: "300",
  },
  {
    id: "course-hrm-hrm410",
    code: "HRM410",
    title: "Global Working",
    departmentId: "dept-hrm",
    level: "300",
  },
  {
    id: "course-hrm-bmg410",
    code: "BMG410",
    title: "Cameroon Business Environment",
    departmentId: "dept-hrm",
    level: "300",
  },

  // Logistics and Transport Management (LOT) — 400 Level
  {
    id: "course-lot-bmg406",
    code: "BMG406",
    title: "Entrepreneurship",
    departmentId: "dept-lot",
    level: "400",
  },
  {
    id: "course-lot-spt100",
    code: "SPT100",
    title: "Sports",
    departmentId: "dept-lot",
    level: "400",
  },
  {
    id: "course-lot-ltm402",
    code: "LTM402",
    title: "Traffic System Management and Control",
    departmentId: "dept-lot",
    level: "400",
  },
  {
    id: "course-lot-ltm404",
    code: "LTM404",
    title: "Manufacturing Logistics",
    departmentId: "dept-lot",
    level: "400",
  },
  {
    id: "course-lot-bmg410",
    code: "BMG410",
    title: "Cameroon Business Environment",
    departmentId: "dept-lot",
    level: "400",
  },

  // Software Engineering (CSC) — 400 Level
  {
    id: "course-csc-hts416",
    code: "HTS416",
    title: "Enterprise Resource Planning (ERP) System Engineering",
    departmentId: "dept-csc",
    level: "400",
  },
  {
    id: "course-csc-bmg406",
    code: "BMG406",
    title: "Entrepreneurship",
    departmentId: "dept-csc",
    level: "400",
  },
  {
    id: "course-csc-hts404",
    code: "HTS404",
    title: "Expert System and Artificial Intelligence",
    departmentId: "dept-csc",
    level: "400",
  },
  {
    id: "course-csc-hts412",
    code: "HTS412",
    title: "Mobile Computing",
    departmentId: "dept-csc",
    level: "400",
  },
  {
    id: "course-csc-spt100",
    code: "SPT100",
    title: "Sports",
    departmentId: "dept-csc",
    level: "400",
  },
  {
    id: "course-csc-hts414",
    code: "HTS414",
    title: "Data Science and Advanced Machine Learning",
    departmentId: "dept-csc",
    level: "400",
  },
  {
    id: "course-csc-bmg410",
    code: "BMG410",
    title: "Cameroon Business Environment",
    departmentId: "dept-csc",
    level: "400",
  },
];

// Venue "TBA" means the source timetable didn't list a hall for that slot.
const timetable: TimetableEntry[] = [
  // Accounting (ACT) — 200 Level
  {
    id: "tt-act-1",
    courseId: "course-act-bmg406",
    day: "Tuesday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "MALIVA",
    lecturer: "Mme Ngala Y.",
  },
  {
    id: "tt-act-2",
    courseId: "course-act-spt100",
    day: "Wednesday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "TBA",
    lecturer: "Mr Lyonga S.",
  },
  {
    id: "tt-act-3",
    courseId: "course-act-bmg410",
    day: "Saturday",
    startTime: "07:30",
    endTime: "10:00",
    venue: "MALIVA",
    lecturer: "Dr. Efande J.",
  },
  {
    id: "tt-act-4",
    courseId: "course-act-bat404",
    day: "Saturday",
    startTime: "10:00",
    endTime: "12:30",
    venue: "OROCK",
    lecturer: "Mr Ekwoge J.",
  },
  {
    id: "tt-act-5",
    courseId: "course-act-bat402",
    day: "Saturday",
    startTime: "12:30",
    endTime: "15:00",
    venue: "TBA",
    lecturer: "Mr Ndepeng J.",
  },

  // Human Resources Management (HRM) — 300 Level
  {
    id: "tt-hrm-1",
    courseId: "course-hrm-hrm402",
    day: "Tuesday",
    startTime: "12:30",
    endTime: "15:00",
    venue: "TBA",
    lecturer: "Mme Nebane B.",
  },
  {
    id: "tt-hrm-2",
    courseId: "course-hrm-bmg406",
    day: "Tuesday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "MALIVA",
    lecturer: "Dr. Ngala Y.",
  },
  {
    id: "tt-hrm-3",
    courseId: "course-hrm-spt100",
    day: "Wednesday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "TBA",
    lecturer: "Mr Lyonga S.",
  },
  {
    id: "tt-hrm-4",
    courseId: "course-hrm-hrm410",
    day: "Friday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "TBA",
    lecturer: "Mr Bukeh J.",
  },
  {
    id: "tt-hrm-5",
    courseId: "course-hrm-bmg410",
    day: "Saturday",
    startTime: "07:30",
    endTime: "10:00",
    venue: "MALIVA",
    lecturer: "Dr. Efande J.",
  },

  // Logistics and Transport Management (LOT) — 400 Level
  {
    id: "tt-lot-1",
    courseId: "course-lot-bmg406",
    day: "Tuesday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "MALIVA",
    lecturer: "Dr. Ngala Y.",
  },
  {
    id: "tt-lot-2",
    courseId: "course-lot-spt100",
    day: "Wednesday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "TBA",
    lecturer: "Mr Lyonga S.",
  },
  {
    id: "tt-lot-3",
    courseId: "course-lot-ltm402",
    day: "Thursday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "TBA",
    lecturer: "Mme Ngwa P.",
  },
  {
    id: "tt-lot-4",
    courseId: "course-lot-ltm404",
    day: "Friday",
    startTime: "12:30",
    endTime: "15:00",
    venue: "TBA",
    lecturer: "Mr Chia E.",
  },
  {
    id: "tt-lot-5",
    courseId: "course-lot-bmg410",
    day: "Saturday",
    startTime: "07:30",
    endTime: "10:00",
    venue: "MALIVA",
    lecturer: "Dr. Efande J.",
  },

  // Software Engineering (CSC) — 400 Level
  {
    id: "tt-csc-1",
    courseId: "course-csc-hts416",
    day: "Tuesday",
    startTime: "07:30",
    endTime: "10:00",
    venue: "TBA",
    lecturer: "Mr Ayuk H.",
  },
  {
    id: "tt-csc-2",
    courseId: "course-csc-bmg406",
    day: "Tuesday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "MALIVA",
    lecturer: "Dr. Ngala Y.",
  },
  {
    id: "tt-csc-3",
    courseId: "course-csc-hts404",
    day: "Wednesday",
    startTime: "10:00",
    endTime: "12:30",
    venue: "TBA",
    lecturer: "Mr Kingue P.",
  },
  {
    id: "tt-csc-4",
    courseId: "course-csc-hts412",
    day: "Wednesday",
    startTime: "12:30",
    endTime: "15:00",
    venue: "TBA",
    lecturer: "Mr Bomoke P.",
  },
  {
    id: "tt-csc-5",
    courseId: "course-csc-spt100",
    day: "Wednesday",
    startTime: "15:00",
    endTime: "17:30",
    venue: "TBA",
    lecturer: "Mr Lyonga S.",
  },
  {
    id: "tt-csc-6",
    courseId: "course-csc-hts414",
    day: "Thursday",
    startTime: "07:30",
    endTime: "10:00",
    venue: "TBA",
  },
  {
    id: "tt-csc-7",
    courseId: "course-csc-bmg410",
    day: "Saturday",
    startTime: "07:30",
    endTime: "10:00",
    venue: "MALIVA",
    lecturer: "Dr. Efande J.",
  },
];

export async function ensureSeeded(): Promise<void> {
  // Reference data is now hosted in Supabase. Seed the database via
  // the provided supabase/schema.sql file or the Supabase Dashboard.
  return;
}
