import { backendFetch } from "@/data/backend-client";

export type SendEmailPayload = {
  email: string;
  subject: string;
  body: string;
};

export type SendEmailResponse = {
  status: "sent";
  email: string;
};

export async function sendEmail(
  payload: SendEmailPayload,
): Promise<SendEmailResponse> {
  return backendFetch<SendEmailResponse>("/send-email", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type HealthResponse = {
  status: "ok";
};

export async function getBackendHealth(): Promise<HealthResponse> {
  return backendFetch<HealthResponse>("/health");
}
