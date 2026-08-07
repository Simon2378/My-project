import Constants from "expo-constants";
import { Platform } from "react-native";

const platformDefaultBackendUrl = () => {
  if (Platform.OS === "android") {
    return "http://10.0.2.2:8000";
  }
  if (Platform.OS === "ios") {
    return "http://127.0.0.1:8000";
  }
  return "http://localhost:8000";
};

const backendUrl =
  (Constants.expoConfig?.extra?.backendUrl as string | undefined) ??
  platformDefaultBackendUrl();

export const BACKEND_URL = backendUrl;

export type SendEmailPayload = {
  email: string;
  subject: string;
  body: string;
};

export async function backendFetch<T>(
  path: string,
  init?: Omit<RequestInit, "body"> & { body?: string },
): Promise<T> {
  const url = path.startsWith("/")
    ? `${BACKEND_URL}${path}`
    : `${BACKEND_URL}/${path}`;
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const errorMessage = json?.detail || json?.message || response.statusText;
    throw new Error(`Backend request failed: ${errorMessage}`);
  }

  return json as T;
}
