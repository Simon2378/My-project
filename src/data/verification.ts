// Generates and checks short-lived email confirmation codes for sign-up.
//
// This uses Supabase Auth OTP / email verification.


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
