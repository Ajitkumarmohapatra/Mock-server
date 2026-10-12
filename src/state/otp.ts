import { nextUuid, state, type Otp } from './store.ts';

export const VALID_OTP = '123456';
export const EXPIRED_OTP = '000000';

const TEN_MINUTES = 10 * 60 * 1000;
const RESEND_WINDOW = 15 * 60 * 1000;

export const OTP_ERRORS = {
  invalid: { error: 'INVALID_OTP', message: 'Invalid OTP' },
  used: { error: 'OTP_ALREADY_USED', message: 'OTP already used' },
  maxAttempts: {
    error: 'OTP_MAX_ATTEMPTS_EXCEEDED',
    message: 'Maximum verification attempts exceeded. Please request a new OTP.',
  },
  expired: { error: 'OTP_EXPIRED', message: 'OTP has expired' },
  rateLimited: { error: 'OTP_RATE_LIMIT_EXCEEDED', message: 'Too many OTP requests. Please try again later.' },
  deliveryFailed: { error: 'OTP_DELIVERY_FAILED', message: 'Failed to send OTP' },
};

export function isRateLimited(recipient: string): boolean {
  const since = Date.now() - TEN_MINUTES;
  return state.otps.filter((o) => o.recipient === recipient && o.createdAt >= since).length >= 5;
}

export function issueOtp(purpose: Otp['purpose'], recipient: string, refId: string | null = null): Otp {
  const now = Date.now();
  for (const old of state.otps) {
    if (old.recipient === recipient && !old.used && old.expiresAt > now && now - old.createdAt < RESEND_WINDOW) {
      old.expiresAt = now;
    }
  }
  const otp: Otp = {
    requestId: nextUuid(),
    purpose,
    recipient,
    code: VALID_OTP,
    attempts: 0,
    used: false,
    expiresAt: now + TEN_MINUTES,
    createdAt: now,
    refId,
  };
  state.otps.push(otp);
  return otp;
}

export function checkOtp(requestId: string, code: string, matches: (otp: Otp) => boolean) {
  const otp = state.otps.find((o) => o.requestId === requestId && matches(o));
  if (!otp) return OTP_ERRORS.invalid;
  if (otp.used) return OTP_ERRORS.used;
  if (otp.attempts >= 5) return OTP_ERRORS.maxAttempts;
  if (otp.expiresAt < Date.now() || code === EXPIRED_OTP) return OTP_ERRORS.expired;
  if (code !== otp.code) {
    otp.attempts += 1;
    return OTP_ERRORS.invalid;
  }
  otp.used = true;
  return null;
}

export function isUuid(value: unknown): boolean {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
