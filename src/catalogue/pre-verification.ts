import { emptyNotFound, jwtInvalid, jwtMissing, poaFailures, poaValidation, poaServerError, rateLimited, serviceUnavailable } from './common.ts';
import type { Endpoint, Flow, Preset, Source } from './types.ts';

type Check = { code: string | null; reason: string | null; status: string | null; value: string };

function check(field: 'name' | 'pan' | 'date_of_birth', status: string | null, code: string | null = null, reason: string | null = null): Check {
  return { code, reason, status, value: `{{res.${field}.value}}` };
}

function banks(status: string | null, code: string | null = null, reason: string | null = null): unknown {
  return { $each: '{{res.bank_accounts}}', as: { code, reason, status, value: '{{item.value}}' } };
}

function readiness(status: string | null, code: string | null = null, reason: string | null = null, modification: unknown = null) {
  return { code, modification, reason, status };
}

/** A completed pre-verification where everything passed, with `overrides` applied. */
function completed(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    '...': '{{res}}',
    status: 'completed',
    readiness: readiness('verified'),
    name: check('name', 'verified'),
    pan: check('pan', 'verified'),
    date_of_birth: check('date_of_birth', 'verified'),
    bank_accounts: banks('verified'),
    completed_at: '{{now_compact}}',
    updated_at: '{{now_compact}}',
    ...overrides,
  };
}

function preset(id: string, label: string, source: Source[], body: unknown, note?: string): Preset {
  return { id, label, source, status: 200, body, note };
}

const inProgress = {
  '...': '{{res}}',
  status: 'accepted',
  readiness: readiness(null),
  name: check('name', null),
  pan: check('pan', null),
  date_of_birth: check('date_of_birth', null),
  bank_accounts: banks(null),
  completed_at: null,
};

const READINESS_ROUTES: Array<[string, string, Source[]]> = [
  ['kyc_unavailable', 'no KYC on record, core-server routes to fresh KYC', ['prod', 'sandbox']],
  ['kyc_onhold', 'KYC on hold, routes to modify KYC', ['prod', 'sandbox']],
  ['kyc_rejected', 'KYC rejected, routes to fresh KYC', ['prod', 'sandbox']],
  ['kyc_deactivated', 'KYC deactivated, not eligible', ['sandbox']],
  ['kyc_legacy', 'legacy KYC, routes to modify KYC', ['sandbox']],
  ['kyc_underprocess', 'KYC under process, KYC step skipped', ['prod', 'sandbox']],
  ['kyc_incomplete', 'KYC incomplete, routes to modify KYC', ['prod', 'sandbox']],
  ['unknown', 'KYC status unknown, not eligible', ['sandbox']],
  ['upstream_error', 'KRA upstream error, not eligible', ['prod']],
];

const getPresets: Preset[] = [
  preset('completed_all_verified', '200 Completed: PAN, name, DOB, KYC readiness and bank all verified', ['prod', 'sandbox'], completed()),
  preset('accepted_in_progress', '200 Accepted: checks still running (all statuses null)', ['prod', 'sandbox'], inProgress),
  preset(
    'identity_verified_bank_pending',
    '200 Accepted: identity verified, bank check still pending',
    ['sandbox'],
    completed({ status: 'accepted', bank_accounts: banks(null), completed_at: null }),
    'Sandbox account numbers ending 2357/9999 stay pending ~15 minutes before failing.',
  ),
  ...READINESS_ROUTES.map(([code, meaning, source]) =>
    preset(`readiness_${code}`, `200 Readiness failed: ${code} (${meaning})`, source, completed({ readiness: readiness('failed', code) })),
  ),
  preset(
    'readiness_rate_limit_exceeded',
    '200 Readiness kyc_rate_limit_exceeded (KYC check limit reached for this PAN)',
    ['sandbox', 'prod'],
    completed({ readiness: readiness(null, 'kyc_rate_limit_exceeded', 'KYC check limit reached for this PAN') }),
    'Appears after ~7 checks of one PAN. Not in core-server ReadinessCode enum, so this exercises an unhandled code.',
  ),
  preset(
    'readiness_modification_failed',
    '200 Readiness kyc_incomplete with a failed modification request',
    ['prod'],
    completed({ readiness: readiness('failed', 'kyc_incomplete', null, { status: 'failed', requested_at: '{{now}}' }) }),
  ),
  preset(
    'readiness_modification_successful',
    '200 Readiness verified after a successful modification',
    ['sandbox'],
    completed({ readiness: readiness('verified', null, null, { status: 'successful', requested_at: '{{now}}' }) }),
  ),
  preset(
    'pan_invalid',
    '200 PAN invalid (name and DOB also fail as mismatch, as on sandbox)',
    ['prod', 'sandbox'],
    completed({
      readiness: readiness('failed', 'unknown'),
      pan: check('pan', 'failed', 'invalid'),
      name: check('name', 'failed', 'mismatch'),
      date_of_birth: check('date_of_birth', 'failed', 'mismatch'),
    }),
  ),
  preset('pan_invalid_only', '200 PAN invalid, name and DOB verified', ['prod'], completed({ pan: check('pan', 'failed', 'invalid') })),
  preset(
    'pan_aadhaar_not_linked',
    '200 PAN not linked with Aadhaar',
    ['prod', 'sandbox'],
    completed({ pan: check('pan', 'failed', 'aadhaar_not_linked') }),
  ),
  preset('name_mismatch', '200 Name mismatch', ['prod', 'sandbox'], completed({ name: check('name', 'failed', 'mismatch') })),
  preset('dob_mismatch', '200 Date of birth mismatch', ['prod', 'sandbox'], completed({ date_of_birth: check('date_of_birth', 'failed', 'mismatch') })),
  preset(
    'name_and_dob_mismatch',
    '200 Name and DOB mismatch',
    ['prod'],
    completed({ name: check('name', 'failed', 'mismatch'), date_of_birth: check('date_of_birth', 'failed', 'mismatch') }),
  ),
  preset('pan_upstream_error', '200 PAN check upstream_error (core-server retries once after 30 s)', ['prod'], completed({ pan: check('pan', 'failed', 'upstream_error') })),
  preset('name_upstream_error', '200 Name check upstream_error', ['docs'], completed({ name: check('name', 'failed', 'upstream_error') })),
  preset('dob_upstream_error', '200 DOB check upstream_error', ['docs'], completed({ date_of_birth: check('date_of_birth', 'failed', 'upstream_error') })),
  preset(
    'prod_combo_incomplete_mismatch_aadhaar',
    '200 Real prod combo: kyc_incomplete + name mismatch + Aadhaar not linked',
    ['prod'],
    completed({
      readiness: readiness('failed', 'kyc_incomplete', null, { status: 'failed', requested_at: '{{now}}' }),
      name: check('name', 'failed', 'mismatch'),
      pan: check('pan', 'failed', 'aadhaar_not_linked'),
    }),
  ),
  preset('bank_low_confidence', '200 Bank failed: low_confidence', ['prod', 'sandbox'], completed({ bank_accounts: banks('failed', 'low_confidence') })),
  preset('bank_uncertain', '200 Bank failed: uncertain', ['prod'], completed({ bank_accounts: banks('failed', 'uncertain') })),
  preset(
    'bank_verification_failed',
    '200 Bank failed: bank_verification_failed',
    ['prod', 'sandbox'],
    completed({ bank_accounts: banks('failed', 'bank_verification_failed') }),
  ),
  preset(
    'bank_account_proof_required',
    '200 Bank failed: bank_account_proof_required',
    ['docs'],
    completed({ bank_accounts: banks('failed', 'bank_account_proof_required') }),
  ),
  emptyNotFound,
  rateLimited,
  jwtMissing,
  jwtInvalid,
  poaServerError,
  serviceUnavailable,
];

const createPresets: Preset[] = [
  preset('accepted', '200 Accepted (checks run asynchronously)', ['prod', 'sandbox'], inProgress),
  preset('completed_immediately', '200 Completed immediately, everything verified', ['docs'], completed()),
  poaValidation('invalid_name', '400 name: not a valid name', [{ field: 'name', message: 'not a valid name' }], ['prod', 'sandbox']),
  poaValidation(
    'invalid_pan',
    '400 Invalid investor identifier + not a valid pan',
    [
      { field: 'pre_verification_request', message: 'Invalid investor identifier' },
      { field: 'pan', message: 'not a valid pan' },
    ],
    ['prod', 'sandbox'],
  ),
  poaValidation(
    'invalid_account_number',
    '400 bank account number not valid',
    [{ field: 'bank_accounts[0].value.account_number', message: 'not a valid account number' }],
    ['prod'],
  ),
  poaValidation(
    'empty_account_number',
    '400 bank account number must not be empty',
    [{ field: 'bank_accounts[0].value.account_number', message: 'must not be empty' }],
    ['sandbox'],
  ),
  poaValidation('invalid_ifsc', '400 not a valid IFSC code', [{ field: 'bank_accounts[0].value.ifsc_code', message: 'not a valid IFSC code' }], ['sandbox']),
  poaValidation(
    'unsupported_account_type',
    '400 Unsupported account_type',
    [
      {
        field: 'bank_accounts[0].value.account_type',
        message: "Unsupported value 'foo'. Supports one of [savings, current, nre_savings, nro_savings] and its case sensitive",
      },
    ],
    ['sandbox'],
  ),
  poaValidation(
    'identifier_pan_mismatch',
    '400 Investor identifier and pan must be same',
    [{ field: 'pre_verification_request', message: 'Investor identifier and pan must be same' }],
    ['sandbox'],
  ),
  poaValidation('invalid_dob', '400 invalid date of birth', [{ field: 'date_of_birth', message: 'invalid date of birth' }], ['sandbox']),
  poaValidation(
    'nothing_to_verify',
    '400 Nothing to verify (empty body)',
    [
      {
        field: 'pre_verification_request',
        message: 'Provide investor identifier or bank accounts or pan details(pan, name and dob) for verification',
      },
    ],
    ['sandbox'],
  ),
  ...poaFailures,
];

const reads = [
  'id',
  'status',
  'readiness.status',
  'readiness.code',
  'pan.status / code / reason',
  'name.status / code / reason',
  'date_of_birth.status / code / reason',
  'bank_accounts[0].status / code / reason',
];

const createPreVerification: Endpoint = {
  id: 'poa.pre_verifications.create',
  flow: 'Pre-verification',
  partner: 'Cybrilla POA',
  method: 'POST',
  path: '/poa/pre_verifications',
  title: 'Submit PAN / name / DOB / KYC readiness / bank verification',
  caller: 'OnboardingService.submitInvestorReadiness (onboarding.service.ts:111)',
  trigger: 'POST /v1/users/pan/verify, POST /v1/wealth/pre-verification, bank account add, hourly KYC re-check cron',
  reads,
  docs: 'https://poa.cybrilla.com/docs/additional-apis/pre-verifications',
  resource: { type: 'pre_verification', op: 'create' },
  defaultPreset: 'accepted',
  presets: createPresets,
};

const getPreVerification: Endpoint = {
  id: 'poa.pre_verifications.get',
  flow: 'Pre-verification',
  partner: 'Cybrilla POA',
  method: 'GET',
  path: '/poa/pre_verifications/:id',
  title: 'Fetch verification result',
  caller: 'OnboardingService.investorReadinessStatus (onboarding.service.ts:227)',
  trigger: 'Polled after submit: identity 1/2/4/8 s, bank 2/4/8/16 s; also KYC evaluation and webhook paths',
  reads,
  docs: 'https://poa.cybrilla.com/docs/additional-apis/pre-verifications',
  resource: { type: 'pre_verification', op: 'get', idFrom: 'param' },
  defaultPreset: 'completed_all_verified',
  presets: getPresets,
};

export const preVerificationFlow: Flow = {
  name: 'Pre-verification',
  description: 'PAN, name, DOB, KYC readiness (KRA) and bank account checks through Cybrilla POA.',
  resources: [
    {
      type: 'pre_verification',
      idPrefix: 'pv_',
      sample: {
        object: 'pre_verification',
        id: 'pv_019524df153e953026f326d016af27ad',
        status: 'accepted',
        investor_identifier: 'ABCPE1234F',
        readiness: { code: null, modification: null, reason: null, status: null },
        name: { code: null, reason: null, status: null, value: 'Test User' },
        pan: { code: null, reason: null, status: null, value: 'ABCPE1234F' },
        bank_accounts: null,
        date_of_birth: { code: null, reason: null, status: null, value: '1990-01-01' },
        created_at: '2026-10-13T11:08:18+0530',
        completed_at: null,
        updated_at: '2026-10-13T11:08:18+0530',
      },
    },
  ],
  endpoints: [createPreVerification, getPreVerification],
};
