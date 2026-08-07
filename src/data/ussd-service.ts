import { Platform } from "react-native";

const DEFAULT_BACKEND_URL =
  process.env.EXPO_PUBLIC_BACKEND_URL ||
  (Platform.OS === "android"
    ? "http://10.0.2.2:8000"
    : "http://localhost:8000");

async function postJson<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(`${DEFAULT_BACKEND_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((data as { detail?: string }).detail || "Request failed.");
  }
  return data as T;
}

type RegisterUssdSessionPayload = {
  sessionId: string;
  courseId: string;
  lecturerId: string;
  expiresAt: number;
};

type RegisterUssdSessionResponse = {
  ok: boolean;
  code: string;
  dialString: string;
  instructions: string;
};

type SubmitUssdAttendancePayload = {
  code: string;
  sessionId: string;
  studentId: string;
};

type SubmitUssdAttendanceResponse = {
  ok: boolean;
  reason?: string;
  sessionId?: string;
  studentId?: string;
  verificationMethod?: string;
};

export async function registerUssdSession(
  payload: RegisterUssdSessionPayload,
): Promise<RegisterUssdSessionResponse> {
  return postJson<RegisterUssdSessionResponse>(
    "/attendance/ussd/register",
    payload,
  );
}

export async function submitUssdAttendance(
  payload: SubmitUssdAttendancePayload,
): Promise<SubmitUssdAttendanceResponse> {
  return postJson<SubmitUssdAttendanceResponse>(
    "/attendance/ussd/submit",
    payload,
  );
}
