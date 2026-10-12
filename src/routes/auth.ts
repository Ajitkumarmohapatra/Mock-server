import { Router } from 'express';
import { IFSC_NOT_FOUND, ifscDetails } from '../fixtures/funds.ts';
import { bodyOf, fail, invalid } from '../mock/http.ts';
import { checkOtp, isRateLimited, issueOtp, isUuid, OTP_ERRORS } from '../state/otp.ts';
import { liveOrders, state, type User } from '../state/store.ts';
import { fullName, INCOME_SLABS, loginUserJson, PAN_RE, userJson } from '../state/user.ts';

export const auth = Router();

const FIFTEEN_DAYS = 15 * 24 * 60 * 60 * 1000;
const MOCK_SESSION_ID = '00000000-0000-4000-8000-00000000c0de';
const NAME_RE = /^[A-Za-z\s.\-']+$/;
const PAN_IDENTITY = { firstName: 'Riya', lastName: 'Sharma', fullName: 'RIYA SHARMA', dateOfBirth: '1994-03-21' };

const ENUMS: Record<string, string[]> = {
  incomeSlab: INCOME_SLABS,
  occupationType: [
    'business',
    'professional',
    'retired',
    'housewife',
    'student',
    'public_sector',
    'private_sector',
    'government_sector',
    'others',
  ],
  sourceOfWealth: ['salary', 'business', 'gift', 'ancestral_property', 'rental_income', 'prize_money', 'royalty', 'others'],
  pepDetails: ['pep_exposed', 'pep_related', 'not_applicable'],
};

const TEXT_FIELDS = [
  'city',
  'state',
  'pincode',
  'houseNo',
  'addressLine1',
  'areaLocality',
  'landmark',
  'fatherName',
  'spouseName',
  'motherName',
  'maritalStatus',
  'qualification',
  'residenceType',
  'occupation',
  'natureOfBusiness',
  'aadhaarLastFour',
] as const;

const ADDITIONAL_FIELDS = [
  'fatherName',
  'spouseName',
  'motherName',
  'occupation',
  'natureOfBusiness',
  'maritalStatus',
  'qualification',
  'incomeSlab',
  'residenceType',
];

const PINCODES: Record<string, { city: string; state: string }> = {
  '560001': { city: 'Bengaluru', state: 'Karnataka' },
  '400001': { city: 'Mumbai', state: 'Maharashtra' },
  '110001': { city: 'New Delhi', state: 'Delhi' },
};

const PAN_FAILURES: Record<string, string> = {
  name_mismatch: "The name on your PAN doesn't match our records. Our support team will reach out to you.",
  dob_mismatch: "The date of birth on your PAN doesn't match our records. Our support team will reach out to you.",
  pan_invalid: "We couldn't find this PAN. Please check the number and try again.",
  aadhaar_not_linked:
    'Your PAN is not linked to your Aadhaar. Please link them on the income tax portal and come back to continue.',
  upstream_error: "We couldn't verify your PAN right now. Please try again in a little while.",
};

const PAN_IN_USE = {
  error: 'PAN_ALREADY_IN_USE',
  maskedMobile: '+91 ••••• 3210',
  message: 'PAN is already verified for another user',
};

const FAQ_SETS = [
  'mobile_otp',
  'email',
  'pan',
  'amount_frequency',
  'resume_setup',
  'personal_details',
  'digilocker',
  'signature',
  'bank',
  'autopay',
  'one_time_payment',
  'payment_issue',
  'review_consent',
  'awaiting_debit',
  'sip_management',
  'history',
  'fund_details',
  'withdraw_review',
  'withdraw_pending',
  'invest_intro',
  'help_center',
];

function normalizeMobile(raw: string): string | null {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits) || /^(\d)\1+$/.test(digits)) return null;
  return digits;
}

function base64Url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

export function mockToken(userId: string, extra: Record<string, unknown> = {}): string {
  const iat = Math.floor(Date.now() / 1000);
  const payload = { id: userId, sessionId: MOCK_SESSION_ID, ...extra, iat, exp: iat + FIFTEEN_DAYS / 1000 };
  return `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url(payload)}.bW9jay1zaWduYXR1cmU`;
}

function recipientFor(channel: string, identifier: string): string | null {
  return channel === 'mobile' ? normalizeMobile(identifier) : identifier.trim().toLowerCase();
}

auth.post('/api/v1/auth/otp/request', (req, res) => {
  const b = bodyOf(req);
  if (b.channel !== 'mobile' && b.channel !== 'email') {
    invalid(res, { channel: 'channel must be one of the following values: email, mobile' });
    return;
  }
  if (typeof b.identifier !== 'string') {
    invalid(res, { identifier: 'identifier must be a string' });
    return;
  }
  const recipient = recipientFor(b.channel, b.identifier);
  const failure = (error: string) => res.json({ requestId: null, success: false, error });
  if (!recipient) return failure('Unprocessable Entity Exception');
  if (state.outcomes.otpRequest === 'rate_limited' || isRateLimited(recipient)) return failure(OTP_ERRORS.rateLimited.message);
  if (state.outcomes.otpRequest === 'delivery_failed') return failure(OTP_ERRORS.deliveryFailed.message);
  const otp = issueOtp(b.channel === 'mobile' ? 'login' : 'email', recipient);
  res.json({ requestId: otp.requestId, success: true, error: null });
});

auth.post('/api/v1/auth/otp/verify', (req, res) => {
  const b = bodyOf(req);
  const errors: Record<string, string> = {};
  if (!isUuid(b.requestId)) errors.requestId = 'requestId must be a UUID';
  if (typeof b.otpCode !== 'string' || !b.otpCode) errors.otpCode = 'otpCode should not be empty';
  if (typeof b.identifier !== 'string' || !b.identifier) errors.identifier = 'identifier should not be empty';
  if (b.channel !== 'mobile' && b.channel !== 'email') errors.channel = 'channel must be one of the following values: email, mobile';
  if (Object.keys(errors).length) return invalid(res, errors);
  const channel = b.channel as string;
  const recipient = recipientFor(channel, b.identifier as string);
  if (!recipient) return invalid(res, { mobile: 'Invalid mobile number. Must be 10 digits and start with 6-9.' });
  const purpose = channel === 'mobile' ? 'login' : 'email';
  const error = checkOtp(b.requestId as string, b.otpCode as string, (o) => o.recipient === recipient && o.purpose === purpose);
  if (error) {
    res.status(400).json(error);
    return;
  }
  const user = state.user;
  if (channel === 'mobile') {
    user.mobile = recipient;
    user.isMobileVerified = true;
  } else {
    user.email = recipient;
    user.isEmailVerified = true;
  }
  if (b.generateAuth === false) {
    res.json({ user: loginUserJson(user) });
    return;
  }
  res.json({
    refreshToken: mockToken(user.id, { hash: 'mock-refresh' }),
    token: mockToken(user.id),
    tokenExpires: Date.now() + FIFTEEN_DAYS,
    user: loginUserJson(user),
    loggedInAt: new Date().toISOString(),
  });
});

function googleEmail(idToken: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8'));
    return typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
  } catch {
    return null;
  }
}

auth.post('/api/v1/auth/email/google/verify', (req, res) => {
  const idToken = bodyOf(req).idToken;
  if (typeof idToken !== 'string' || !idToken) return invalid(res, { idToken: 'idToken should not be empty' });
  const outcome = state.outcomes.googleEmail;
  if (outcome === 'unavailable') {
    res.status(503).json({ error: 'GOOGLE_AUTH_CONFIGURATION_ERROR', message: 'Google verification is unavailable right now.' });
    return;
  }
  if (outcome === 'invalid_token') {
    res.status(422).json({ error: 'INVALID_GOOGLE_TOKEN', message: 'We could not verify that Google sign-in. Please try again.' });
    return;
  }
  if (outcome === 'email_mismatch') {
    res.status(422).json({
      status: 422,
      error: 'GOOGLE_EMAIL_MISMATCH',
      message: 'Your account already has a different verified email address. Verify with an OTP instead.',
    });
    return;
  }
  if (outcome === 'email_in_use') {
    res.status(422).json({
      status: 422,
      error: 'EMAIL_ALREADY_IN_USE',
      message: 'This email is already linked to another account. Please use a different email.',
      errors: { email: 'emailAlreadyExists' },
    });
    return;
  }
  const email = googleEmail(idToken) ?? state.user.email ?? 'qa.tester@example.com';
  const alreadyVerified = state.user.isEmailVerified && state.user.email === email;
  state.user.email = email;
  state.user.isEmailVerified = true;
  res.json({ success: true, email, alreadyVerified });
});

auth.post('/api/v1/auth/logout', (_req, res) => {
  res.json({ message: 'Logged out' });
});

auth.post('/api/v1/users/device', (req, res) => {
  const platform = bodyOf(req).platform;
  if (platform !== 'ios' && platform !== 'android') {
    return invalid(res, { platform: 'platform must be one of the following values: ios, android' });
  }
  res.json({ success: true });
});

auth.get('/api/v1/users/device/conversion-value', (req, res) => {
  const raw = req.query.measurementStartedAt;
  const start = typeof raw === 'string' ? Date.parse(raw) : NaN;
  if (typeof raw === 'string' && (Number.isNaN(start) || start > Date.now() + 5 * 60 * 1000)) {
    return invalid(res, { measurementStartedAt: 'measurementStartedAt must be a valid ISO 8601 date string' });
  }
  const since = Number.isNaN(start) ? 0 : start;
  const orders = liveOrders();
  if (orders.some((o) => o.activatedAt && Date.parse(o.activatedAt) >= since)) return res.json({ fineValue: 3, coarseValue: 'high' });
  if (orders.some((o) => Date.parse(o.createdAt) >= since)) return res.json({ fineValue: 2, coarseValue: 'medium' });
  res.json(since === 0 ? { fineValue: 1, coarseValue: 'low' } : { fineValue: 0, coarseValue: 'low' });
});

auth.post('/api/v1/users/pan/details', (req, res) => {
  const pan = String(bodyOf(req).panNumber ?? '').trim().toUpperCase();
  if (!PAN_RE.test(pan)) return invalid(res, { panNumber: 'panNumber must be a valid PAN number' });
  if (state.user.isPanVerified) return fail(res, 400, 'PAN is already verified for this user');
  const outcome = state.outcomes.panLookup;
  if (outcome === 'pan_in_use') {
    res.status(400).json(PAN_IN_USE);
    return;
  }
  if (outcome === 'attempts_exhausted') {
    res.status(400).json({
      error: 'attempts_exhausted',
      message: "We couldn't verify your PAN. Our support team will reach out to you.",
      attemptsRemaining: 0,
    });
    return;
  }
  state.user.pendingPan = pan;
  if (outcome === 'identity_required') {
    res.status(400).json({
      error: 'identity_required',
      message: "We couldn't fetch the details for this PAN. Please enter your name and date of birth.",
      attemptsRemaining: 2,
    });
    return;
  }
  res.json({ fullName: PAN_IDENTITY.fullName, dateOfBirth: PAN_IDENTITY.dateOfBirth });
});

function isUnder18(dateOfBirth: string | null): boolean {
  if (!dateOfBirth) return false;
  const dob = new Date(dateOfBirth);
  const adult = new Date(Date.UTC(dob.getUTCFullYear() + 18, dob.getUTCMonth(), dob.getUTCDate()));
  return adult.getTime() > Date.now();
}

auth.post('/api/v1/users/pan/verify', (req, res) => {
  const raw = bodyOf(req).panNumber;
  const pan = typeof raw === 'string' && raw ? raw.trim().toUpperCase() : (state.user.pendingPan ?? state.user.panNumber);
  if (typeof raw === 'string' && raw && !PAN_RE.test(pan ?? '')) return invalid(res, { panNumber: 'panNumber must be a valid PAN number' });
  const user = state.user;
  if (user.isPanVerified) return void res.status(201).json({ success: true });
  if (!pan) return fail(res, 400, 'PAN number is required to verify the account');
  if (isUnder18(user.dateOfBirth)) return fail(res, 400, 'You must be at least 18 to continue');
  const outcome = state.outcomes.panVerify;
  if (outcome === 'pan_in_use') {
    res.status(400).json(PAN_IN_USE);
    return;
  }
  if (outcome !== 'verified') {
    res.status(400).json({ error: outcome, message: PAN_FAILURES[outcome], attemptsRemaining: 2 });
    return;
  }
  user.panNumber = pan;
  user.pendingPan = null;
  user.isPanVerified = true;
  user.hasInvestmentAccount = true;
  user.firstName ??= PAN_IDENTITY.firstName;
  user.lastName ??= PAN_IDENTITY.lastName;
  user.dateOfBirth ??= `${PAN_IDENTITY.dateOfBirth}T00:00:00.000Z`;
  res.status(201).json({ success: true });
});

function normalizeGender(value: string): string {
  const v = value.trim().toLowerCase();
  if (v === 'm' || v === 'male') return 'male';
  if (v === 'f' || v === 'female') return 'female';
  return 'transgender';
}

function validateUpdate(b: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of ['firstName', 'middleName', 'lastName']) {
    const value = b[field];
    if (value !== undefined && value !== null && (typeof value !== 'string' || !NAME_RE.test(value))) {
      errors[field] = `${field} must contain only letters, spaces, hyphens, dots or apostrophes`;
    }
  }
  if (b.email !== undefined && (typeof b.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email))) {
    errors.email = 'email must be an email';
  }
  if (b.dateOfBirth !== undefined && (typeof b.dateOfBirth !== 'string' || Number.isNaN(Date.parse(b.dateOfBirth)))) {
    errors.dateOfBirth = 'dateOfBirth must be a Date instance';
  }
  for (const [field, values] of Object.entries(ENUMS)) {
    if (b[field] !== undefined && b[field] !== null && !values.includes(String(b[field]))) {
      errors[field] = `${field} must be one of the following values: ${values.join(', ')}`;
    }
  }
  return errors;
}

function applyUpdate(user: User, b: Record<string, unknown>): void {
  for (const field of ['firstName', 'middleName', 'lastName'] as const) {
    if (b[field] !== undefined) user[field] = (b[field] as string | null) || null;
  }
  if (typeof b.email === 'string') {
    const email = b.email.toLowerCase();
    if (email !== user.email) user.isEmailVerified = false;
    user.email = email;
  }
  if (typeof b.dateOfBirth === 'string') user.dateOfBirth = `${b.dateOfBirth.slice(0, 10)}T00:00:00.000Z`;
  if (typeof b.gender === 'string' && b.gender.trim()) user.gender = normalizeGender(b.gender);
  for (const field of Object.keys(ENUMS) as (keyof typeof ENUMS)[]) {
    if (b[field] !== undefined) (user as unknown as Record<string, unknown>)[field] = b[field];
  }
  for (const field of TEXT_FIELDS) {
    if (b[field] !== undefined) user[field] = b[field] === null ? null : String(b[field]);
  }
  if (typeof b.pincode === 'string') {
    const place = PINCODES[b.pincode];
    user.city = place?.city ?? user.city;
    user.state = place?.state ?? user.state;
    user.district = user.city;
  }
  const keys = Object.keys(b);
  if (keys.includes('dateOfBirth') && keys.includes('gender') && !keys.some((k) => ADDITIONAL_FIELDS.includes(k))) {
    user.status = 'basic_details_submitted';
  }
  if (ADDITIONAL_FIELDS.every((k) => b[k] !== undefined && b[k] !== null)) user.status = 'additional_details_submitted';
}

auth.get('/api/v1/users/:id', (_req, res) => {
  res.json(userJson(state.user));
});

auth.post('/api/v1/users/:id', (req, res) => {
  const b = bodyOf(req);
  const errors = validateUpdate(b);
  if (Object.keys(errors).length) return invalid(res, errors);
  applyUpdate(state.user, b);
  res.json(userJson(state.user, false));
});

auth.post('/api/v1/leads', (req, res) => {
  const b = bodyOf(req);
  const now = new Date().toISOString();
  const utm = b.utm && typeof b.utm === 'object' && Object.values(b.utm).some(Boolean) ? b.utm : leadUtm(null);
  res.status(201).json({
    id: 'LED10000001',
    email: typeof b.email === 'string' ? b.email : null,
    mobile: typeof b.mobile === 'string' ? b.mobile : null,
    firstName: null,
    lastName: null,
    status: 'initiated',
    source: null,
    productInterest: b.productInterest ?? null,
    referralCode: typeof b.referralCode === 'string' ? b.referralCode : null,
    context: null,
    remarks: null,
    utm,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });
});

function leadUtm(platform: unknown, rawReferrer: unknown = null) {
  return {
    source: rawReferrer ? 'organic' : 'unknown',
    platform: typeof platform === 'string' ? platform : null,
    partner: null,
    utmSource: null,
    campaign: null,
    adGroup: null,
    ad: null,
    campaignId: null,
    adGroupId: null,
    adId: null,
    medium: rawReferrer ? 'organic' : null,
    term: null,
    content: null,
    clickId: null,
    rawReferrer: typeof rawReferrer === 'string' ? rawReferrer : null,
    analyticsInstanceId: null,
    resolvedBy: null,
    enrichmentStatus: 'not_required',
  };
}

auth.post('/api/v1/leads/install-referrer', (req, res) => {
  const b = bodyOf(req);
  if (b.platform !== undefined && !['ios', 'android', 'web'].includes(String(b.platform))) {
    return invalid(res, { platform: 'platform must be one of the following values: ios, android, web' });
  }
  res.json({ ...leadUtm(b.platform, b.installReferrer), capturedAt: new Date().toISOString() });
});

auth.get('/api/v1/referrals/referrer', (req, res) => {
  const code = String(req.query['referral-code'] ?? '').trim().toUpperCase();
  if (!code) {
    res.status(400).json({ error: 'INVALID_REFERRAL_CODE' });
    return;
  }
  if (code === 'FRIEND') return res.json({ referrerName: 'Asha Verma', valid: true });
  if (code === state.user.referralCode) return res.json({ referrerName: fullName(state.user), valid: true });
  res.json({ referrerName: null, valid: false });
});

auth.get('/api/v1/faqs', (req, res) => {
  const set = String(req.query.set ?? '');
  if (!FAQ_SETS.includes(set)) return fail(res, 400, `No active FAQs for set ${set}`);
  res.json({
    faqs: [1, 2, 3].map((n) => ({
      key: `${set}_0${n}`,
      question: `Sample question ${n} for ${set.replace(/_/g, ' ')} (mock)`,
      answer: 'This is placeholder FAQ content served by the local mock server.',
      isTop: n === 1,
    })),
  });
});

auth.get('/api/v1/lookup/ifsc', (req, res) => {
  const details = ifscDetails(String(req.query.ifsc ?? ''));
  if (!details) {
    res.status(404).json(IFSC_NOT_FOUND);
    return;
  }
  res.json(details);
});

auth.post('/api/consents', (req, res) => {
  const b = bodyOf(req);
  if (typeof b.userId !== 'string') return invalid(res, { userId: 'userId must be a string' });
  if (!b.consents || typeof b.consents !== 'object') return invalid(res, { consents: 'consents must be an object' });
  res.json({ success: true, message: 'Consents updated successfully' });
});
