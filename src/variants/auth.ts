import type { EndpointVariants } from './types.ts';

type Scalar = string | number | boolean | null;
type Fields = Record<string, Scalar>;

const REQUEST_ID = '00000000-0000-4000-8000-0000000000a1';
const ACCESS_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IlVTUjEwMDAwMDAxIiwic2Vzc2lvbklkIjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMGMxIiwiaWF0IjoxNzkxNjI2NDAwLCJleHAiOjE3OTI5MjI0MDB9.bW9jay1zaWduYXR1cmUtbm90LXZhbGlk';
const REFRESH_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IlVTUjEwMDAwMDAxIiwic2Vzc2lvbklkIjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMGMxIiwiaGFzaCI6Im1vY2swMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwaGFzaCIsImlhdCI6MTc5MTYyNjQwMCwiZXhwIjoxODA3MTc4NDAwfQ.bW9jay1zaWduYXR1cmUtbm90LXZhbGlk';
const TOKEN_EXPIRES = 1792922400000;
const LOGGED_IN_AT = '2026-10-10T10:00:00.000Z';
const DOB = '1994-03-21T00:00:00.000Z';
const EMAIL = 'riya.sharma@example.com';
const MASKED_EMAIL = 'riy******rma@example.com';
const MASKED_MOBILE = '90******01';
const MASKED_PAN = 'AB******4F';
const ANALYTICS_INSTANCE_ID = '0f1e2d3c4b5a69788796a5b4c3d2e1f0';
const CAPTURED_AT = '2026-10-10T10:00:01.000Z';

const USER_BASE: Fields = {
  id: 'USR10000001',
  firstName: null,
  middleName: null,
  lastName: null,
  email: null,
  status: 'initiated',
  portfolioHoldingsStatus: 'not_fetched',
  portfolioHoldingsLastFetchedAt: null,
  mobile: MASKED_MOBILE,
  panNumber: null,
  isPanVerified: false,
  isMobileVerified: true,
  isEmailVerified: false,
  dateOfBirth: null,
  gender: null,
  city: null,
  state: null,
  pincode: null,
  houseNo: null,
  addressLine1: null,
  district: null,
  areaLocality: null,
  landmark: null,
  regularKycStatus: 'pending',
  vcipKycStatus: 'pending',
  regularKycVerifiedAt: null,
  vcipKycVerifiedAt: null,
  fatherName: null,
  spouseName: null,
  motherName: null,
  maritalStatus: null,
  qualification: null,
  incomeSlab: null,
  residenceType: null,
  occupation: null,
  natureOfBusiness: null,
  occupationType: null,
  sourceOfWealth: null,
  pepDetails: null,
  residentialStatus: null,
  referralCode: 'AQZK',
  referredBy: null,
  lender: null,
};

function userBody(overrides: Fields = {}): Fields {
  return { ...USER_BASE, ...overrides };
}

const NAMED: Fields = { firstName: 'Riya', lastName: 'Sharma', dateOfBirth: DOB };
const PAN_DONE: Fields = { ...NAMED, panNumber: MASKED_PAN, isPanVerified: true, fatherName: 'Anil Sharma' };
const EMAIL_PENDING: Fields = { ...PAN_DONE, email: EMAIL, isEmailVerified: false };
const ALL_VERIFIED: Fields = { ...EMAIL_PENDING, isEmailVerified: true };
const WEALTH_DETAILS: Fields = {
  ...ALL_VERIFIED,
  gender: 'female',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
  addressLine1: '12 Sample Street, Indiranagar',
  district: 'Bengaluru',
  maritalStatus: 'Single',
  incomeSlab: 'Rs. 5 Lakhs to Rs. 10 Lakhs',
  occupationType: 'private_sector',
  sourceOfWealth: 'salary',
  pepDetails: 'not_applicable',
};

const LOGIN_USER_BASE: Fields = {
  id: 'USR10000001',
  firstName: null,
  middleName: null,
  lastName: null,
  email: null,
  mobile: MASKED_MOBILE,
  status: 'initiated',
  referralCode: 'AQZK',
};

function loginUser(overrides: Fields = {}): Fields {
  return { ...LOGIN_USER_BASE, ...overrides };
}

function loginBody(user: Fields) {
  return { refreshToken: REFRESH_TOKEN, token: ACCESS_TOKEN, tokenExpires: TOKEN_EXPIRES, user, loggedInAt: LOGGED_IN_AT };
}

function badRequest(message: string) {
  return { message, error: 'Bad Request', statusCode: 400 };
}

function invalid(errors: Record<string, string>) {
  return { status: 422, errors };
}

const PAN_MESSAGES = {
  name_mismatch: "The name on your PAN doesn't match our records. Our support team will reach out to you.",
  dob_mismatch: "The date of birth on your PAN doesn't match our records. Our support team will reach out to you.",
  name_and_dob_mismatch:
    "The name and date of birth on your PAN don't match our records. Our support team will reach out to you.",
  aadhaar_not_linked:
    'Your PAN is not linked to your Aadhaar. Please link them on the income tax portal and come back to continue.',
  pan_invalid: "We couldn't find this PAN. Please check the number and try again.",
  attempts_exhausted: "We couldn't verify your PAN. Our support team will reach out to you.",
  upstream_error: "We couldn't verify your PAN right now. Please try again in a little while.",
  identity_required: "We couldn't fetch the details for this PAN. Please enter your name and date of birth.",
  unknown: "We couldn't verify your PAN. Our support team will reach out to you.",
};

function panFailure(reason: keyof typeof PAN_MESSAGES, attemptsRemaining: number) {
  return { error: reason, message: PAN_MESSAGES[reason], attemptsRemaining };
}

const PAN_IN_USE = {
  error: 'PAN_ALREADY_IN_USE',
  maskedMobile: '+91 ••••• 0002',
  message: 'PAN is already verified for another user',
};

const NAME_RULE = 'must contain only letters, spaces, hyphens, dots or apostrophes';

const CAPTURE_BASE: Fields = {
  source: 'unknown',
  platform: null,
  partner: null,
  utmSource: null,
  campaign: null,
  adGroup: null,
  ad: null,
  campaignId: null,
  adGroupId: null,
  adId: null,
  medium: null,
  term: null,
  content: null,
  clickId: null,
  rawReferrer: null,
  analyticsInstanceId: null,
  resolvedBy: null,
  enrichmentStatus: 'not_required',
};

function capture(overrides: Fields): Fields {
  return { ...CAPTURE_BASE, ...overrides, capturedAt: CAPTURED_AT };
}

const STORED_UTM_BASE: Fields = {
  ad: null,
  adId: null,
  term: null,
  medium: null,
  source: 'unknown',
  adGroup: null,
  clickId: null,
  content: null,
  partner: null,
  campaign: null,
  platform: null,
  adGroupId: null,
  utmSource: null,
  campaignId: null,
  resolvedBy: null,
  rawReferrer: null,
  enrichmentStatus: 'not_required',
  analyticsInstanceId: null,
};

const STORED_ORGANIC_UTM: Fields = {
  ad: null,
  adId: null,
  term: null,
  medium: 'organic',
  source: 'organic',
  adGroup: null,
  clickId: null,
  content: null,
  partner: null,
  campaign: null,
  platform: 'android',
  adGroupId: null,
  utmSource: 'google-play',
  campaignId: null,
  capturedAt: '2026-09-01T09:00:05.000Z',
  enrichedAt: null,
  resolvedBy: null,
  rawReferrer: 'utm_source=google-play&utm_medium=organic',
  enrichmentError: null,
  enrichmentStatus: 'not_required',
  enrichmentAttempts: 0,
  analyticsInstanceId: null,
};

const STORED_GOOGLE_UTM: Fields = {
  ad: null,
  adId: null,
  term: null,
  medium: null,
  source: 'google',
  adGroup: 'SIP Starters',
  clickId: 'TeSt-GcLiD-0001',
  content: null,
  partner: null,
  campaign: 'Search - SIP - Brand',
  platform: 'android',
  adGroupId: '150000000001',
  utmSource: 'google-ads',
  campaignId: '21000000001',
  capturedAt: '2026-10-08T09:00:05.000Z',
  enrichedAt: '2026-10-08T09:00:09.000Z',
  resolvedBy: 'ga4',
  rawReferrer: 'gclid=TeSt-GcLiD-0001',
  enrichmentError: null,
  enrichmentStatus: 'completed',
  enrichmentAttempts: 1,
  analyticsInstanceId: ANALYTICS_INSTANCE_ID,
};

const META_REFERRER =
  'utm_source=apps.facebook.com&utm_campaign=fb4a&utm_content=%7B%22app%22%3A1234567890%2C%22t%22%3A1791625800%2C%22source%22%3A%7B%22data%22%3A%22deadbeefcafe0001%22%2C%22nonce%22%3A%22abad1dea0002%22%7D%7D';

function leadBody(overrides: Record<string, Scalar | Fields>) {
  return {
    id: 'LED10000001',
    email: null,
    mobile: '9000000001',
    firstName: null,
    lastName: null,
    status: 'initiated',
    source: null,
    productInterest: null,
    referralCode: null,
    context: null,
    remarks: null,
    utm: CAPTURE_BASE,
    createdAt: '2026-10-10T09:59:58.000Z',
    updatedAt: '2026-10-10T09:59:58.000Z',
    deletedAt: null,
    ...overrides,
  };
}

const HELP_FAQS = [
  {
    key: 'help_center_01',
    question: 'How do I start a SIP on BlinkMoney?',
    answer: 'Pick an amount and frequency, verify your PAN and email, add your bank account and set up autopay.',
    isTop: true,
  },
  {
    key: 'help_center_02',
    question: 'When will my units be allotted?',
    answer: 'Units usually appear one to two business days after the money leaves your bank.',
    isTop: true,
  },
  {
    key: 'help_center_03',
    question: 'Can I pause or cancel my SIP?',
    answer: 'Yes. Open the SIP from your portfolio and choose cancel. Debits already in progress still complete.',
    isTop: false,
  },
];

export const AUTH_VARIANTS: EndpointVariants[] = [
  {
    module: 'Auth & profile',
    method: 'POST',
    path: '/api/v1/auth/otp/request',
    title: 'Request login or email OTP',
    variants: [
      {
        id: 'sent',
        label: 'OTP sent',
        status: 200,
        body: { requestId: REQUEST_ID, success: true, error: null },
        expect: 'Mobile: the OTP screen opens with a 30 s resend timer; email: the code input appears under the address.',
      },
      {
        id: 'rate-limited',
        label: 'Too many OTP requests (200, success false)',
        status: 200,
        body: { requestId: null, success: false, error: 'Too many OTP requests. Please try again later.' },
        expect: "Stays on the input step and shows the fallback 'Could not send OTP. Try again.' (email: 'Failed to send OTP. Please try again.'; resend: 'Could not resend OTP. Retry.').",
      },
      {
        id: 'delivery-failed',
        label: 'SMS / email delivery failed (200, success false)',
        status: 200,
        body: { requestId: null, success: false, error: 'Failed to send OTP' },
        expect: "Stays on the input step and shows 'Could not send OTP. Try again.' (email: 'Failed to send OTP. Please try again.').",
      },
      {
        id: 'invalid-mobile',
        label: 'Invalid mobile number (200, success false)',
        status: 200,
        body: { requestId: null, success: false, error: 'Unprocessable Entity Exception' },
        expect: "Stays on the mobile step and shows 'Could not send OTP. Try again.'; the raw error is only logged.",
      },
      {
        id: 'invalid-channel',
        label: 'Validation: bad channel (422)',
        status: 422,
        body: invalid({ channel: 'channel must be one of the following values: email, mobile' }),
        expect: 'Shows the raw validation text as the error, because otp/request is allowed to surface backend messages.',
      },
      {
        id: 'missing-identifier',
        label: 'Validation: identifier missing (422)',
        status: 422,
        body: invalid({ identifier: 'identifier must be a string' }),
        expect: "Shows 'identifier must be a string' under the input; no OTP step.",
      },
    ],
  },
  {
    module: 'Auth & profile',
    method: 'POST',
    path: '/api/v1/auth/otp/verify',
    title: 'Verify login or email OTP',
    variants: [
      {
        id: 'login-new-user',
        label: 'Login: brand-new user',
        status: 200,
        body: loginBody(loginUser()),
        expect: 'Signs in; with no wealth orders and an unverified PAN the welcome story (/signup/welcome) plays, then the amount step opens.',
      },
      {
        id: 'login-existing-user',
        label: 'Login: existing user with name and masked email',
        status: 200,
        body: loginBody(loginUser({ firstName: 'Riya', lastName: 'Sharma', email: MASKED_EMAIL })),
        expect: 'Signs in without the welcome story; the onboarding gate (GET /users/:id) routes to the next pending step or Home.',
      },
      {
        id: 'login-email-only',
        label: 'Login: existing user, no name, short email masked as *@domain',
        status: 200,
        body: loginBody(loginUser({ email: '*@example.com' })),
        expect: 'Signs in and skips the welcome story because the login user already has an email; the gate picks the step.',
      },
      {
        id: 'login-legacy-status',
        label: 'Login: legacy user, non-initiated status, no referral code',
        status: 200,
        body: loginBody(loginUser({ status: 'mf_holdings_fetched', referralCode: null })),
        expect: "Signs in and skips the welcome story because status is not 'initiated'; the gate picks the step.",
      },
      {
        id: 'email-verified',
        label: 'Email OTP verified (generateAuth false)',
        status: 200,
        body: { user: loginUser({ firstName: 'Riya', lastName: 'Sharma', email: MASKED_EMAIL }) },
        expect: 'Email screen marks the email verified, shows the success state and continues to bank add.',
      },
      {
        id: 'invalid-otp',
        label: 'Wrong code (400 INVALID_OTP)',
        status: 400,
        body: { error: 'INVALID_OTP', message: 'Invalid OTP' },
        expect: "Shows 'Incorrect code: Double-check the SMS and re-enter.' (email: '...the email...') and counts a failure; the 5th failure locks the number for 15 min.",
      },
      {
        id: 'otp-already-used',
        label: 'Code already used (400 OTP_ALREADY_USED)',
        status: 400,
        body: { error: 'OTP_ALREADY_USED', message: 'OTP already used' },
        expect: "Shows 'This code was already used. Request a fresh one.'; the email screen enables resend immediately.",
      },
      {
        id: 'otp-max-attempts',
        label: 'Too many wrong tries (400 OTP_MAX_ATTEMPTS_EXCEEDED)',
        status: 400,
        body: {
          error: 'OTP_MAX_ATTEMPTS_EXCEEDED',
          message: 'Maximum verification attempts exceeded. Please request a new OTP.',
        },
        expect: "Shows 'Too many wrong tries. Request a new code.' and locks the number locally at once.",
      },
      {
        id: 'otp-expired',
        label: 'Code expired or superseded by resend (400 OTP_EXPIRED)',
        status: 400,
        body: { error: 'OTP_EXPIRED', message: 'OTP has expired' },
        expect: "Shows 'Code expired. Tap resend below to get a fresh one.' (email: 'Code expired. Request a fresh one below.' with resend enabled).",
      },
      {
        id: 'invalid-mobile-format',
        label: 'Mobile not 10 digits starting 6-9 (422)',
        status: 422,
        body: invalid({ mobile: 'Invalid mobile number. Must be 10 digits and start with 6-9.' }),
        expect: "Shows the generic 'Something went wrong. Please try again.' on the OTP screen.",
      },
      {
        id: 'invalid-mobile-same-digits',
        label: 'Mobile with all digits the same (422)',
        status: 422,
        body: invalid({ mobile: 'Invalid mobile number. All digits cannot be the same.' }),
        expect: "Shows the generic 'Something went wrong. Please try again.' on the OTP screen.",
      },
      {
        id: 'invalid-request-id',
        label: 'Validation: requestId not a UUID (422)',
        status: 422,
        body: invalid({ requestId: 'requestId must be a UUID' }),
        expect: "Shows the generic 'Something went wrong. Please try again.'; no attempt is counted.",
      },
    ],
  },
  {
    module: 'Auth & profile',
    method: 'POST',
    path: '/api/v1/auth/email/google/verify',
    title: 'Verify email with Google',
    variants: [
      {
        id: 'verified',
        label: 'Email verified with Google',
        status: 200,
        body: { success: true, email: EMAIL, alreadyVerified: false },
        expect: 'Email screen patches the profile to the Google address as verified and shows the success state.',
      },
      {
        id: 'already-verified',
        label: 'Same email was already verified',
        status: 200,
        body: { success: true, email: EMAIL, alreadyVerified: true },
        expect: 'Same success state as a fresh verification; the app ignores alreadyVerified.',
      },
      {
        id: 'config-error',
        label: 'Google not configured (503 GOOGLE_AUTH_CONFIGURATION_ERROR)',
        status: 503,
        body: { error: 'GOOGLE_AUTH_CONFIGURATION_ERROR', message: 'Google verification is unavailable right now.' },
        expect: "Shows \"Google verification isn't available right now. Please verify with an OTP.\"",
      },
      {
        id: 'invalid-token',
        label: 'Google token rejected (422 INVALID_GOOGLE_TOKEN)',
        status: 422,
        body: { error: 'INVALID_GOOGLE_TOKEN', message: 'We could not verify that Google sign-in. Please try again.' },
        expect: "Shows \"We couldn't confirm that Google account. Try again, or verify with an OTP.\"",
      },
      {
        id: 'email-not-verified',
        label: 'Google email unverified (422 GOOGLE_EMAIL_NOT_VERIFIED)',
        status: 422,
        body: { error: 'GOOGLE_EMAIL_NOT_VERIFIED', message: 'Google has not verified this email address.' },
        expect: "Shows \"Google hasn't verified that address. Verify with an OTP instead.\"",
      },
      {
        id: 'email-mismatch',
        label: 'Different email already verified (422 GOOGLE_EMAIL_MISMATCH)',
        status: 422,
        body: {
          status: 422,
          error: 'GOOGLE_EMAIL_MISMATCH',
          message: 'Your account already has a different verified email address. Verify with an OTP instead.',
        },
        expect: "Shows 'Your account already has a different verified email. Verify with an OTP instead.'",
      },
      {
        id: 'email-in-use',
        label: 'Email linked to another account (422 EMAIL_ALREADY_IN_USE)',
        status: 422,
        body: {
          status: 422,
          error: 'EMAIL_ALREADY_IN_USE',
          message: 'This email is already linked to another account. Please use a different email.',
          errors: { email: 'emailAlreadyExists' },
        },
        expect: "Shows 'This email is already linked to another BlinkMoney account.'",
      },
      {
        id: 'user-not-found',
        label: 'User missing (404 USER_NOT_FOUND)',
        status: 404,
        body: { status: 404, error: 'USER_NOT_FOUND', message: 'User not found' },
        expect: "Shows the fallback \"We couldn't verify with Google. Try again, or verify with an OTP.\"",
      },
      {
        id: 'empty-id-token',
        label: 'Validation: idToken empty (422)',
        status: 422,
        body: invalid({ idToken: 'idToken should not be empty' }),
        expect: "Shows the fallback \"We couldn't verify with Google. Try again, or verify with an OTP.\"",
      },
    ],
  },
  {
    module: 'Auth & profile',
    method: 'POST',
    path: '/api/v1/auth/logout',
    title: 'Log out',
    variants: [
      {
        id: 'logged-out',
        label: 'Logged out',
        status: 200,
        body: { message: 'Logged out' },
        expect: 'App clears every local store and returns to /signup/verify/mobile; the old token now gets 401.',
      },
    ],
  },
  {
    module: 'Auth & profile',
    method: 'POST',
    path: '/api/v1/users/device',
    title: 'Report device attribution',
    variants: [
      {
        id: 'registered',
        label: 'Device info stored',
        status: 200,
        body: { success: true },
        expect: 'No UI change; prod iOS/Android builds treat the report as delivered.',
      },
      {
        id: 'invalid-platform',
        label: 'Validation: platform not ios/android (422)',
        status: 422,
        body: invalid({ platform: 'platform must be one of the following values: ios, android' }),
        expect: "No UI change; the app logs 'device attribution reporting failed' and drops this report.",
      },
      {
        id: 'invalid-att-status',
        label: 'Validation: unknown attStatus (422)',
        status: 422,
        body: invalid({ attStatus: 'attStatus must be one of the following values: not_determined, restricted, denied, authorized' }),
        expect: "No UI change; the app logs 'device attribution reporting failed' and drops this report.",
      },
    ],
  },
  {
    module: 'Auth & profile',
    method: 'GET',
    path: '/api/v1/users/device/conversion-value',
    title: 'SKAdNetwork conversion value',
    variants: [
      {
        id: 'order-placed',
        label: 'Order activated in window (3, high)',
        status: 200,
        body: { fineValue: 3, coarseValue: 'high' },
        expect: 'iOS prod build applies SKAN fine value 3 / coarse high on-device if it is above the last applied value.',
      },
      {
        id: 'order-started',
        label: 'Order created in window (2, medium)',
        status: 200,
        body: { fineValue: 2, coarseValue: 'medium' },
        expect: 'iOS prod build applies SKAN fine value 2 / coarse medium if it is above the last applied value.',
      },
      {
        id: 'signed-up',
        label: 'Signed up in window (1, low)',
        status: 200,
        body: { fineValue: 1, coarseValue: 'low' },
        expect: 'iOS prod build applies SKAN fine value 1 / coarse low if nothing higher was applied.',
      },
      {
        id: 'none',
        label: 'Nothing in window (0, low)',
        status: 200,
        body: { fineValue: 0, coarseValue: 'low' },
        expect: 'Nothing changes on-device unless no value was ever applied, in which case 0 / low is applied.',
      },
      {
        id: 'future-start',
        label: 'Validation: measurementStartedAt in the future (422)',
        status: 422,
        body: invalid({ measurementStartedAt: 'measurementStartedAt must not be in the future' }),
        expect: "No UI change; the app logs 'skan conversion value sync failed' and applies nothing.",
      },
      {
        id: 'invalid-start',
        label: 'Validation: measurementStartedAt not ISO 8601 (422)',
        status: 422,
        body: invalid({
          measurementStartedAt:
            'measurementStartedAt must not be in the future, measurementStartedAt must be a valid ISO 8601 date string',
        }),
        expect: "No UI change; the app logs 'skan conversion value sync failed' and applies nothing.",
      },
    ],
  },
  {
    module: 'Auth & profile',
    method: 'POST',
    path: '/api/v1/users/pan/details',
    title: 'Look up PAN identity',
    variants: [
      {
        id: 'found',
        label: 'Identity found',
        status: 200,
        body: { fullName: 'RIYA SHARMA', dateOfBirth: '1994-03-21' },
        expect: 'Identity confirmation sheet shows RIYA SHARMA and the date of birth for the user to confirm.',
      },
      {
        id: 'found-middle-name',
        label: 'Identity found with middle name',
        status: 200,
        body: { fullName: 'RIYA KUMARI SHARMA', dateOfBirth: '1994-03-21' },
        expect: 'Confirmation sheet shows the full name; confirming saves first RIYA, middle KUMARI, last SHARMA before verify.',
      },
      {
        id: 'found-short-name',
        label: 'Identity found but name under 2 characters',
        status: 200,
        body: { fullName: 'R', dateOfBirth: '1994-03-21' },
        expect: "Opens the manual form with \"We couldn't fetch your full details. Please enter your name and date of birth.\"",
      },
      {
        id: 'identity-required-2-left',
        label: 'Details unavailable, 2 PAN tries left (400 identity_required)',
        status: 400,
        body: panFailure('identity_required', 2),
        expect: "Opens the manual name + DOB form with the callout \"We couldn't fetch your PAN details\".",
      },
      {
        id: 'identity-required-1-left',
        label: 'Details unavailable, 1 PAN try left (400 identity_required)',
        status: 400,
        body: panFailure('identity_required', 1),
        expect: 'Opens the manual name + DOB form with the same callout; attemptsRemaining does not change the screen.',
      },
      {
        id: 'identity-required-0-left',
        label: 'Details unavailable, 0 PAN tries left (400 identity_required)',
        status: 400,
        body: panFailure('identity_required', 0),
        expect: 'Still opens the manual name + DOB form; identity_required never stops the flow.',
      },
      {
        id: 'attempts-exhausted',
        label: 'Fourth distinct PAN (400 attempts_exhausted)',
        status: 400,
        body: panFailure('attempts_exhausted', 0),
        expect: "Stops on the failed screen: \"We couldn't verify your PAN. Our support team will reach out to you.\"",
      },
      {
        id: 'pan-in-use',
        label: 'PAN verified on another account (400 PAN_ALREADY_IN_USE)',
        status: 400,
        body: PAN_IN_USE,
        expect: "Popup 'Already linked to the BlinkMoney account on +91 ••••• 0002' and the same text under the PAN field.",
      },
      {
        id: 'already-verified',
        label: 'PAN already verified for this user (400)',
        status: 400,
        body: badRequest('PAN is already verified for this user'),
        expect: 'Treated as already verified: the screen returns to its loading step instead of showing an error.',
      },
      {
        id: 'invalid-pan',
        label: 'Validation: bad PAN format (422)',
        status: 422,
        body: invalid({ panNumber: 'panNumber must be a valid PAN number' }),
        expect: "Opens the manual form with 'Please enter your name and date of birth to continue.'",
      },
      {
        id: 'empty-pan',
        label: 'Validation: empty PAN (422)',
        status: 422,
        body: invalid({ panNumber: 'panNumber must be a valid PAN number, panNumber should not be empty' }),
        expect: "Opens the manual form with 'Please enter your name and date of birth to continue.'",
      },
      {
        id: 'user-not-found',
        label: 'User missing (404)',
        status: 404,
        body: { message: 'User not found', error: 'Not Found', statusCode: 404 },
        expect: "Opens the manual form with 'Please enter your name and date of birth to continue.'",
      },
    ],
  },
  {
    module: 'Auth & profile',
    method: 'POST',
    path: '/api/v1/users/pan/verify',
    title: 'Verify PAN',
    variants: [
      {
        id: 'verified',
        label: 'PAN verified (201, also when already verified)',
        status: 201,
        body: { success: true },
        expect: 'App re-reads GET /users/:id; with isPanVerified, panNumber, firstName and DOB set it shows PAN verified and moves on.',
      },
      {
        id: 'name-mismatch',
        label: 'Name mismatch (400 name_mismatch)',
        status: 400,
        body: panFailure('name_mismatch', 2),
        expect: "Stops on the failed screen: \"The name on your PAN doesn't match our records. Our support team will reach out to you.\"",
      },
      {
        id: 'dob-mismatch',
        label: 'DOB mismatch (400 dob_mismatch)',
        status: 400,
        body: panFailure('dob_mismatch', 2),
        expect: "Stops on the failed screen: \"The date of birth on your PAN doesn't match our records...\"",
      },
      {
        id: 'name-and-dob-mismatch',
        label: 'Name and DOB mismatch (400 name_and_dob_mismatch)',
        status: 400,
        body: panFailure('name_and_dob_mismatch', 2),
        expect: "Stops on the failed screen: \"The name and date of birth on your PAN don't match our records...\"",
      },
      {
        id: 'aadhaar-not-linked',
        label: 'PAN not linked to Aadhaar (400 aadhaar_not_linked)',
        status: 400,
        body: panFailure('aadhaar_not_linked', 2),
        expect: "Stops on the failed screen: 'Your PAN is not linked to your Aadhaar. Please link them on the income tax portal...'",
      },
      {
        id: 'pan-invalid-2-left',
        label: 'PAN not found, 2 tries left (400 pan_invalid)',
        status: 400,
        body: panFailure('pan_invalid', 2),
        expect: "Returns to the PAN-only field with \"We couldn't find this PAN. Please check the number and try again.\"",
      },
      {
        id: 'pan-invalid-1-left',
        label: 'PAN not found, 1 try left (400 pan_invalid)',
        status: 400,
        body: panFailure('pan_invalid', 1),
        expect: 'Returns to the PAN-only field with the same message so the user can try one more PAN.',
      },
      {
        id: 'pan-invalid-0-left',
        label: 'PAN not found, no tries left (400 pan_invalid)',
        status: 400,
        body: panFailure('pan_invalid', 0),
        expect: "Stops on the failed screen with \"We couldn't verify your PAN. Our support team will reach out to you.\"",
      },
      {
        id: 'upstream-error',
        label: 'PAN provider down (400 upstream_error)',
        status: 400,
        body: panFailure('upstream_error', 2),
        expect: 'Shows the PAN verification downtime screen; the server retries once in the background after 30 s.',
      },
      {
        id: 'unknown',
        label: 'Unclassified failure (400 unknown)',
        status: 400,
        body: panFailure('unknown', 2),
        expect: "Stops on the failed screen: \"We couldn't verify your PAN. Our support team will reach out to you.\"",
      },
      {
        id: 'identity-required',
        label: 'No name/DOB on file (400 identity_required)',
        status: 400,
        body: { error: 'identity_required', message: PAN_MESSAGES.identity_required },
        expect: "Opens the manual name + DOB form with the callout \"We couldn't fetch your PAN details\".",
      },
      {
        id: 'pan-in-use',
        label: 'PAN verified on another account (400 PAN_ALREADY_IN_USE)',
        status: 400,
        body: PAN_IN_USE,
        expect: "Popup 'Already linked to the BlinkMoney account on +91 ••••• 0002' and the PAN field is marked.",
      },
      {
        id: 'under-18',
        label: 'Date of birth under 18 (400)',
        status: 400,
        body: badRequest('You must be at least 18 to continue'),
        expect: "Shows the generic callout \"We couldn't verify your PAN right now. Please try again.\"",
      },
      {
        id: 'dob-in-future',
        label: 'Date of birth in the future (400)',
        status: 400,
        body: badRequest('Date of birth cannot be in the future'),
        expect: "Marks the DOB field: \"The PAN records didn't confirm this date of birth. Check it against your PAN card.\"",
      },
      {
        id: 'dob-not-valid',
        label: 'Date of birth not valid or over 120 years (400)',
        status: 400,
        body: badRequest('Date of birth is not a valid date'),
        expect: "Marks the DOB field: \"The PAN records didn't confirm this date of birth. Check it against your PAN card.\"",
      },
      {
        id: 'pan-required',
        label: 'No PAN sent and none stored (400)',
        status: 400,
        body: badRequest('PAN number is required to verify the account'),
        expect: "Marks the PAN field: 'Enter your PAN to run the KYC check.'",
      },
      {
        id: 'stored-pan-invalid',
        label: 'Stored PAN has a bad format (400)',
        status: 400,
        body: badRequest('PAN number must be a valid PAN number'),
        expect: "Marks the PAN field: 'Invalid PAN. Five letters, four digits, then one letter — eg. ABCDE1234F.'",
      },
      {
        id: 'invalid-pan',
        label: 'Validation: bad PAN format (422)',
        status: 422,
        body: invalid({ panNumber: 'panNumber must be a valid PAN number' }),
        expect: "Marks the PAN field: 'Invalid PAN. Five letters, four digits, then one letter — eg. ABCDE1234F.'",
      },
      {
        id: 'user-not-found',
        label: 'User missing (404)',
        status: 404,
        body: { message: 'User with ID USR10000001 not found', error: 'Not Found', statusCode: 404 },
        expect: "Shows the generic callout \"We couldn't verify your PAN right now. Please try again.\"",
      },
    ],
  },
  {
    module: 'Auth & profile',
    method: 'GET',
    path: '/api/v1/users/:id',
    title: 'Get profile (onboarding gate)',
    variants: [
      {
        id: 'new-user',
        label: 'New user: only mobile verified',
        status: 200,
        body: userBody(),
        expect: 'Welcome story for a fresh login; then the gate opens the amount step (or the PAN step once an order exists).',
      },
      {
        id: 'new-user-prefilled',
        label: 'New user auto-filled from PAN lookup (PAN verified, email unverified)',
        status: 200,
        body: userBody({
          firstName: 'Riya',
          lastName: 'Sharma',
          email: EMAIL,
          panNumber: MASKED_PAN,
          isPanVerified: true,
          dateOfBirth: DOB,
          gender: 'female',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560001',
          addressLine1: '12 Sample Street, Indiranagar',
          district: 'Bengaluru',
        }),
        expect: 'No welcome story; the gate opens the amount step, or the email step once an order exists.',
      },
      {
        id: 'mobile-not-verified',
        label: 'Mobile not verified',
        status: 200,
        body: userBody({ firstName: 'Riya', lastName: 'Sharma', isMobileVerified: false }),
        expect: 'Gate sends the user to /signup/verify/mobile.',
      },
      {
        id: 'pan-pending-identity-saved',
        label: 'Name and DOB saved, PAN not verified',
        status: 200,
        body: userBody(NAMED),
        expect: 'With an order, the gate opens the PAN step with name and DOB prefilled, and verify skips the identity save.',
      },
      {
        id: 'pan-verified-no-name',
        label: 'PAN verified but first name missing',
        status: 200,
        body: userBody({ panNumber: MASKED_PAN, isPanVerified: true }),
        expect: 'With an order, the PAN step opens in complete-name mode (name only, no PAN input).',
      },
      {
        id: 'email-missing',
        label: 'PAN done, no email',
        status: 200,
        body: userBody(PAN_DONE),
        expect: 'With an order, the gate opens the email step (then bank add).',
      },
      {
        id: 'email-unverified',
        label: 'PAN done, email saved but not verified',
        status: 200,
        body: userBody(EMAIL_PENDING),
        expect: 'With an order, the gate opens the email step with riya.sharma@example.com prefilled.',
      },
      {
        id: 'all-verified',
        label: 'Mobile, PAN and email verified',
        status: 200,
        body: userBody(ALL_VERIFIED),
        expect: 'Gate shows Home if a bank account exists, else the bank step (or the amount step when no order exists).',
      },
      {
        id: 'fully-onboarded',
        label: 'Fully onboarded with wealth details',
        status: 200,
        body: userBody({ ...WEALTH_DETAILS, occupation: 'Salaried' }),
        expect: 'Home when a bank account exists; profile details show the email, DOB and gender, and the stored income slab feeds the SIP suggestion.',
      },
      {
        id: 'different-user',
        label: 'Different user id (magic-link mismatch)',
        status: 200,
        body: userBody({
          ...ALL_VERIFIED,
          id: 'USR10000002',
          firstName: 'Arjun',
          lastName: 'Mehta',
          email: 'arjun.mehta@example.com',
          mobile: '90******02',
          fatherName: 'Vikram Mehta',
          referralCode: 'ARJN',
        }),
        expect: "App-login link shows \"This login link isn't valid\" because the id differs from the link userId.",
      },
      {
        id: 'user-not-found',
        label: 'User deleted or missing (404)',
        status: 404,
        body: { message: 'User with ID USR10000001 not found', error: 'Not Found', statusCode: 404 },
        expect: "Gate shows the \"Couldn't check your account\" recovery screen when no cached profile exists.",
      },
    ],
  },
  {
    module: 'Auth & profile',
    method: 'POST',
    path: '/api/v1/users/:id',
    title: 'Update profile (also shadows /users/devices)',
    variants: [
      {
        id: 'email-saved',
        label: 'Email saved as unverified',
        status: 200,
        body: userBody(EMAIL_PENDING),
        expect: 'Typing riya.sharma@example.com, the email screen requests the email OTP and shows the code input.',
      },
      {
        id: 'identity-saved',
        label: 'PAN step name and DOB saved',
        status: 200,
        body: userBody(NAMED),
        expect: 'PAN screen continues straight to /users/pan/verify.',
      },
      {
        id: 'wealth-details-saved',
        label: 'Wealth additional details saved',
        status: 200,
        body: userBody(WEALTH_DETAILS),
        expect: 'Details screen saves and moves to the next pending wealth step.',
      },
      {
        id: 'support-device-noop',
        label: 'No-op update (support device sync to /users/devices)',
        status: 200,
        body: userBody(ALL_VERIFIED),
        expect: 'Support device sync treats the 200 as delivered; no UI change.',
      },
      {
        id: 'email-in-use',
        label: 'Email linked to another account (422)',
        status: 422,
        body: {
          status: 422,
          message: 'This email is already linked to another account. Please use a different email.',
          errors: { email: 'emailAlreadyExists' },
        },
        expect: "Email screen shows \"We couldn't save your email. Please try again.\"",
      },
      {
        id: 'mobile-in-use',
        label: 'Mobile linked to another account (422)',
        status: 422,
        body: {
          status: 422,
          message: 'This mobile number is already linked to another account.',
          errors: { mobile: 'mobileAlreadyExists' },
        },
        expect: 'The calling screen shows its generic save-failure copy; the app never sends mobile on main.',
      },
      {
        id: 'user-not-found',
        label: 'User missing (404)',
        status: 404,
        body: { status: 404, error: 'User not found' },
        expect: "Email screen shows \"We couldn't save your email. Please try again.\"; the PAN screen shows its generic callout.",
      },
      {
        id: 'invalid-first-name',
        label: 'Validation: first name has digits or symbols (422)',
        status: 422,
        body: invalid({ firstName: `firstName ${NAME_RULE}` }),
        expect: "PAN screen shows the generic callout \"We couldn't verify your PAN right now. Please try again.\"",
      },
      {
        id: 'invalid-last-name',
        label: 'Validation: last name has digits or symbols (422)',
        status: 422,
        body: invalid({ lastName: `lastName ${NAME_RULE}` }),
        expect: "PAN screen shows the generic callout \"We couldn't verify your PAN right now. Please try again.\"",
      },
      {
        id: 'invalid-email',
        label: 'Validation: email format (422)',
        status: 422,
        body: invalid({ email: 'email must be an email' }),
        expect: "Email screen shows \"We couldn't save your email. Please try again.\"",
      },
      {
        id: 'invalid-date-of-birth',
        label: 'Validation: dateOfBirth not YYYY-MM-DD (422)',
        status: 422,
        body: invalid({ dateOfBirth: 'dateOfBirth must be a Date instance' }),
        expect: "PAN screen shows the generic callout \"We couldn't verify your PAN right now. Please try again.\"",
      },
      {
        id: 'invalid-income-slab',
        label: 'Validation: incomeSlab not allowed (422)',
        status: 422,
        body: invalid({
          incomeSlab:
            'incomeSlab must be one of the following values: Upto Rs. 5 Lakhs, Rs. 5 Lakhs to Rs. 10 Lakhs, Rs. 10 Lakhs to Rs. 25 Lakhs, Above Rs. 25 Lakhs',
        }),
        expect: "Additional details screen shows \"We couldn't save these details. Please retry.\"",
      },
      {
        id: 'invalid-occupation-type',
        label: 'Validation: occupationType not allowed (422)',
        status: 422,
        body: invalid({
          occupationType:
            'occupationType must be one of the following values: business, professional, retired, housewife, student, public_sector, private_sector, government_sector, others',
        }),
        expect: "Additional details screen shows \"We couldn't save these details. Please retry.\"",
      },
      {
        id: 'invalid-source-of-wealth',
        label: 'Validation: sourceOfWealth not allowed (422)',
        status: 422,
        body: invalid({
          sourceOfWealth:
            'sourceOfWealth must be one of the following values: salary, business, gift, ancestral_property, rental_income, prize_money, royalty, others',
        }),
        expect: "Additional details screen shows \"We couldn't save these details. Please retry.\"",
      },
      {
        id: 'invalid-pep-details',
        label: 'Validation: pepDetails not allowed (422)',
        status: 422,
        body: invalid({ pepDetails: 'pepDetails must be one of the following values: pep_exposed, pep_related, not_applicable' }),
        expect: "Additional details screen shows \"We couldn't save these details. Please retry.\"",
      },
    ],
  },
  {
    module: 'Leads & referrals',
    method: 'POST',
    path: '/api/v1/leads',
    title: 'Capture signup lead',
    variants: [
      {
        id: 'created',
        label: 'New lead, no UTM',
        status: 201,
        body: leadBody({}),
        expect: 'No UI change; the OTP request proceeds in parallel.',
      },
      {
        id: 'created-with-utm',
        label: 'New lead with app UTM and referral code',
        status: 201,
        body: leadBody({
          referralCode: 'ARJN',
          utm: { utmSource: 'google', utmMedium: 'cpc', utmCampaign: 'sip_launch', gclid: 'TeSt-GcLiD-0001' },
        }),
        expect: 'No UI change; the app UTM is stored verbatim.',
      },
      {
        id: 'existing',
        label: 'Existing lead returned',
        status: 201,
        body: leadBody({
          referralCode: 'ARJN',
          utm: STORED_ORGANIC_UTM,
          createdAt: '2026-09-01T09:00:00.000Z',
          updatedAt: '2026-09-01T09:00:05.000Z',
        }),
        expect: 'No UI change; the echoed mobile matches so nothing is logged.',
      },
    ],
  },
  {
    module: 'Leads & referrals',
    method: 'POST',
    path: '/api/v1/leads/install-referrer',
    title: 'Capture install referrer',
    variants: [
      {
        id: 'organic',
        label: 'Play Store organic install',
        status: 200,
        body: capture({
          source: 'organic',
          platform: 'android',
          utmSource: 'google-play',
          medium: 'organic',
          rawReferrer: 'utm_source=google-play&utm_medium=organic',
        }),
        expect: 'No UI change; the outbox marks the install referrer as synced.',
      },
      {
        id: 'meta',
        label: 'Meta ad install (enrichment pending)',
        status: 200,
        body: capture({
          source: 'meta',
          platform: 'android',
          utmSource: 'apps.facebook.com',
          content: '{"app":1234567890,"t":1791625800,"source":{"data":"deadbeefcafe0001","nonce":"abad1dea0002"}}',
          rawReferrer: META_REFERRER,
          enrichmentStatus: 'pending',
        }),
        expect: 'No UI change; the outbox marks the install referrer as synced.',
      },
      {
        id: 'google',
        label: 'Google Ads click (enrichment pending)',
        status: 200,
        body: capture({
          source: 'google',
          platform: 'android',
          utmSource: 'google-ads',
          clickId: 'TeSt-GcLiD-0001',
          rawReferrer: 'gclid=TeSt-GcLiD-0001',
          analyticsInstanceId: ANALYTICS_INSTANCE_ID,
          enrichmentStatus: 'pending',
        }),
        expect: 'No UI change; the outbox marks the install referrer as synced.',
      },
      {
        id: 'affiliate',
        label: 'Affiliate / creator link',
        status: 200,
        body: capture({
          source: 'affiliate',
          platform: 'android',
          partner: 'moneymattersstudio',
          utmSource: 'moneymattersstudio',
          campaign: 'sip_explainer',
          medium: 'youtube',
          rawReferrer: 'utm_source=moneymattersstudio&utm_medium=youtube&utm_campaign=sip_explainer',
          resolvedBy: 'referrer',
        }),
        expect: 'No UI change; the outbox marks the install referrer as synced.',
      },
      {
        id: 'apple',
        label: 'Apple Search Ads token (enrichment pending)',
        status: 200,
        body: capture({
          source: 'apple',
          platform: 'ios',
          clickId: 'TeStAdSeRvIcEsToKeN0001',
          analyticsInstanceId: ANALYTICS_INSTANCE_ID,
          enrichmentStatus: 'pending',
        }),
        expect: 'No UI change; the outbox marks the install referrer as synced.',
      },
      {
        id: 'unknown',
        label: 'No attribution evidence (stored lead UTM returned)',
        status: 200,
        body: {
          ...STORED_UTM_BASE,
          platform: 'ios',
          analyticsInstanceId: ANALYTICS_INSTANCE_ID,
          capturedAt: CAPTURED_AT,
        },
        expect: 'No UI change; the outbox marks the install referrer as synced.',
      },
      {
        id: 'already-settled',
        label: 'Attribution already settled (stored record returned)',
        status: 200,
        body: STORED_GOOGLE_UTM,
        expect: 'No UI change; the outbox marks the install referrer as synced.',
      },
      {
        id: 'invalid-mobile',
        label: 'Mobile not a valid Indian number (422)',
        status: 422,
        body: invalid({ mobile: 'Invalid mobile number. Must be 10 digits and start with 6-9.' }),
        expect: 'No UI change; the outbox misreads 4xx as transient and retries on later drains up to 6 attempts.',
      },
      {
        id: 'invalid-platform',
        label: 'Validation: platform not ios/android/web (422)',
        status: 422,
        body: invalid({ platform: 'platform must be one of the following values: ios, android, web' }),
        expect: 'No UI change; the outbox misreads 4xx as transient and retries on later drains up to 6 attempts.',
      },
    ],
  },
  {
    module: 'Leads & referrals',
    method: 'GET',
    path: '/api/v1/referrals/referrer',
    title: 'Resolve referral code',
    variants: [
      {
        id: 'valid-user',
        label: 'Code belongs to a user',
        status: 200,
        body: { referrerName: 'Arjun Mehta', valid: true },
        expect: "Code field turns green and an invite card shows 'Arjun Mehta'; the code is sent with the OTP request.",
      },
      {
        id: 'valid-no-name',
        label: 'Code belongs to a user with no name',
        status: 200,
        body: { referrerName: null, valid: true },
        expect: 'Code is accepted and sent with the OTP request, but no invite card or name is shown.',
      },
      {
        id: 'valid-affiliate',
        label: 'Code belongs to an active affiliate',
        status: 200,
        body: { referrerName: 'Money Matters Studio', valid: true },
        expect: "Invite card shows 'Money Matters Studio' (auto-applied links name it in the social proof line instead).",
      },
      {
        id: 'invalid',
        label: 'Code not found',
        status: 200,
        body: { referrerName: null, valid: false },
        expect: "Referral field shows \"This referral code isn't valid.\"",
      },
      {
        id: 'empty-code',
        label: 'Empty code (400 INVALID_REFERRAL_CODE)',
        status: 400,
        body: { error: 'INVALID_REFERRAL_CODE' },
        expect: "Shows \"Couldn't check this code. Retry\"; the OTP request can still proceed without a code.",
      },
    ],
  },
  {
    module: 'Help & lookups',
    method: 'GET',
    path: '/api/v1/faqs',
    title: 'FAQs for a screen set',
    variants: [
      {
        id: 'with-top',
        label: 'Active FAQs, some marked top',
        status: 200,
        body: { faqs: HELP_FAQS },
        expect: "FAQ sheet's top list shows the two isTop items; View all shows all three.",
      },
      {
        id: 'no-top',
        label: 'Active FAQs, none marked top',
        status: 200,
        body: { faqs: HELP_FAQS.map((faq) => ({ ...faq, isTop: false })) },
        expect: 'With no isTop item, every FAQ is shown in the top list.',
      },
      {
        id: 'no-active-set',
        label: 'No active FAQs for the set (400)',
        status: 400,
        body: badRequest('No active FAQs for set help_center'),
        expect: "App treats the 400 as an empty list and shows its bundled FAQ copy (the real message names the requested set).",
      },
    ],
  },
  {
    module: 'Help & lookups',
    method: 'GET',
    path: '/api/v1/lookup/ifsc',
    title: 'IFSC lookup',
    variants: [
      {
        id: 'found',
        label: 'IFSC found (HDFC)',
        status: 200,
        body: { bankName: 'HDFC Bank', branchName: 'MG ROAD', micrCode: '560240002' },
        expect: 'Bank add screen shows HDFC Bank, MG ROAD with its bank logo and the IFSC field is accepted.',
      },
      {
        id: 'found-sbi',
        label: 'IFSC found (SBI)',
        status: 200,
        body: { bankName: 'State Bank of India', branchName: 'INDIRANAGAR', micrCode: '560002015' },
        expect: 'Bank add screen shows State Bank of India, INDIRANAGAR with its bank logo.',
      },
      {
        id: 'found-no-micr',
        label: 'IFSC found without MICR',
        status: 200,
        body: { bankName: 'Sample Co-operative Bank', branchName: 'MAIN BRANCH', micrCode: null },
        expect: 'Bank is resolved and shown normally; micrCode is not used by the screen.',
      },
      {
        id: 'not-found',
        label: 'IFSC not found (404)',
        status: 404,
        body: { statusCode: 404, message: 'Unable to find IFSC details' },
        expect: "IFSC field shows 'IFSC not found' and the account cannot be submitted.",
      },
    ],
  },
  {
    module: 'Consents',
    method: 'POST',
    path: '/api/consents',
    title: 'Save signup consents',
    variants: [
      {
        id: 'updated',
        label: 'Consents updated',
        status: 200,
        body: { success: true, message: 'Consents updated successfully' },
        expect: 'feat/cybrilla-lookups build finishes the mobile OTP step and routes on; the main build never calls this.',
      },
      {
        id: 'missing-user-id',
        label: 'Validation: userId missing (422)',
        status: 422,
        body: invalid({ userId: 'userId must be a string' }),
        expect: "Branch build shows 'Could not save your consent. Tap Retry consent.' and the button becomes Retry consent.",
      },
      {
        id: 'consents-not-object',
        label: 'Validation: consents not an object (422)',
        status: 422,
        body: invalid({ consents: 'consents must be an object' }),
        expect: "Branch build shows 'Could not save your consent. Tap Retry consent.' and the button becomes Retry consent.",
      },
    ],
  },
];
