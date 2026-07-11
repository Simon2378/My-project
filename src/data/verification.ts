// Generates and checks short-lived email confirmation codes for sign-up.
//
// This is a client-side-only stand-in for real email verification: since
// the app has no backend/email service yet, there's no way to actually
// send an email from here (that requires a server calling a provider like
// Resend/SendGrid — an API key can't safely live in the app itself). So
// instead the generated code is shown directly on the "verify" screen, as
// if it had been emailed. Once a real backend + email service exists,
// replace createVerificationCode()'s caller in sign-up.tsx with an API
// call that emails the code instead of displaying it, and the rest of the
// verify-code UI can stay exactly the same.

const CODE_LIFETIME_MS = 10 * 60 * 1000; // 10 minutes

export type PendingVerification = {
  code: string;
  expiresAt: number;
};

// Always a 6-digit string (100000-999999), like a typical email/SMS OTP.
export function createVerificationCode(): PendingVerification {
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  return { code, expiresAt: Date.now() + CODE_LIFETIME_MS };
}

export function isVerificationExpired(pending: PendingVerification): boolean {
  return Date.now() > pending.expiresAt;
}
