import { saveObject } from '../engine/store.ts';
import { v2Error, v2Failures } from './common.ts';
import type { Endpoint, Flow, Preset, Source } from './types.ts';

const FLOW = 'Redemptions';
const TYPE = 'mf_redemption';

const SAMPLE: Record<string, unknown> = {
  object: 'mf_redemption',
  id: 'mfr_1efda82fcf947c8904bc27c86272fe00',
  old_id: 29837,
  mf_investment_account: 'mfia_83fe17c131ba2e66d7080a3ce57e61ce',
  folio_number: '12345678',
  state: 'under_review',
  amount: 28.14,
  units: null,
  scheme: 'INF109K01761',
  gateway: 'ondc',
  redemption_mode: 'normal',
  traded_on: null,
  scheduled_on: '2026-10-13',
  created_at: '2026-10-13T09:45:47+05:30',
  confirmed_at: null,
  submitted_at: null,
  succeeded_at: null,
  failed_at: null,
  reversed_at: null,
  retried_at: null,
  cancelled_at: null,
  acceptance_timestamp: null,
  source_ref_id: 'RED_ORD10000001',
  user_ip: '10.0.0.1',
  server_ip: '10.0.0.1',
  plan: null,
  initiated_by: null,
  initiated_via: null,
  euin: 'E123456',
  partner: null,
  sub_partner_license_code: null,
  failure_code: null,
  order_reference: null,
  consent: { email: null, isd_code: null, mobile: null, otp: null },
  external_investment_account_id: null,
  redeemed_price: null,
  redeemed_units: null,
  redeemed_amount: null,
  redeemed_nav_date: null,
  redemption_bank_account_number: null,
  redemption_bank_account_ifsc_code: null,
};

/** Every lifecycle field reset, so a state preset never inherits stale dates from the stored object. */
const FRESH = {
  traded_on: null,
  confirmed_at: null,
  submitted_at: null,
  succeeded_at: null,
  failed_at: null,
  reversed_at: null,
  retried_at: null,
  cancelled_at: null,
  acceptance_timestamp: null,
  order_reference: null,
  failure_code: null,
  redeemed_price: null,
  redeemed_units: null,
  redeemed_amount: null,
  redeemed_nav_date: null,
};

const CONFIRMED = { ...FRESH, confirmed_at: '{{now}}' };
const SUBMITTED = { ...CONFIRMED, submitted_at: '{{now}}', acceptance_timestamp: '{{now}}', order_reference: '158792' };
const SUCCESSFUL = {
  ...SUBMITTED,
  traded_on: '{{today}}',
  succeeded_at: '{{now}}',
  redeemed_price: 774.0462,
  redeemed_units: 0.0364,
  redeemed_amount: '{{res.amount}}',
  redeemed_nav_date: '{{today}}',
};

function state(name: string, fields: Record<string, unknown>, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { '...': '{{res}}', state: name, ...fields, ...extra };
}

function ok(id: string, label: string, source: Source[], body: unknown, note?: string): Preset {
  return { id, label, source, status: 200, body, note };
}

function invalid(id: string, label: string, field: string, message: string, source: Source[] = ['docs', 'unverified'], note?: string): Preset {
  const preset = v2Error(id, label, 400, message, source, { errors: [{ field, message }] });
  return { ...preset, note: note ?? 'FP documents this rule; the exact error text was never observed.' };
}

const notFound: Preset = {
  ...v2Error('not_found', '404 No order found with given input', 404, 'No order found with given input', ['unverified']),
  note: 'Message copied from the real GET /v2/mf_purchases/:id 404; not yet seen for redemptions.',
};

type Failure = { code: string; meaning: string; source: Source[]; note?: string; unconfirmed?: boolean };

const FAILURES: Failure[] = [
  { code: 'balance_insufficient', meaning: 'balance insufficient', source: ['prod'], note: 'Most common prod redemption failure (356 rows). core-server shows the generic withdrawal copy.' },
  {
    code: 'order_expiry',
    meaning: 'never confirmed by investor',
    source: ['prod', 'docs'],
    unconfirmed: true,
    note: '217 prod rows. Consent was never given, so confirmed_at / submitted_at stay null (as in prod).',
  },
  { code: 'folio_information_missing', meaning: 'folio details missing at gateway', source: ['prod'], note: '83 prod rows; not in FP failure-code docs.' },
  { code: 'folio_balance_marked_lien', meaning: 'balance marked lien', source: ['prod', 'docs'], note: '39 prod rows.' },
  { code: '822007', meaning: 'numeric gateway code, meaning unknown', source: ['prod'], note: '34 prod rows; undocumented numeric code. Exercises core-server fallback copy.' },
  { code: 'folio_balance_zero', meaning: 'folio balance is zero', source: ['prod', 'docs'], note: '10 prod rows.' },
  { code: 'order_failure_at_gateway', meaning: 'technical failure at gateway', source: ['prod', 'docs'], note: '10 prod rows.' },
  { code: 'units_marked_under_lien', meaning: 'units marked under lien', source: ['prod', 'docs'], note: '7 prod rows.' },
  { code: 'unable_to_check_kyc_at_the_moment', meaning: 'KYC check unavailable at gateway', source: ['prod'], note: '2 prod rows; undocumented.' },
  { code: 'folio_balance_insufficient', meaning: 'not enough folio balance', source: ['code', 'docs'], note: 'One of the two codes core-server has specific withdrawal copy for.' },
  { code: 'folio_balance_under_lock_in', meaning: 'units still under lock-in', source: ['code', 'docs'], note: 'One of the two codes core-server has specific withdrawal copy for.' },
  { code: 'folio_balance_under_lock', meaning: 'folio balance under lock-in', source: ['docs'] },
  { code: 'units_under_lock_in', meaning: 'ELSS 3-year lock-in', source: ['docs'] },
  { code: 'insufficient_balance_scheme_folio', meaning: 'insufficient balance in scheme/folio', source: ['docs'] },
  { code: 'amount_invalid', meaning: 'amount outside scheme min/max/multiples', source: ['docs'] },
  { code: 'transaction_amount_units_below_min', meaning: 'amount or units below minimum', source: ['docs'] },
  { code: 'scheme_invalid', meaning: 'redemption not supported in scheme', source: ['docs'] },
  { code: 'consent_missing', meaning: '2FA consent missing', source: ['docs'], unconfirmed: true },
  { code: 'consent_contact_mismatch', meaning: 'consent email/mobile not on folio', source: ['docs'] },
  { code: 'consent_mobile_mismatch', meaning: 'consent mobile not on folio', source: ['docs'] },
  { code: 'consent_email_mismatch', meaning: 'consent email not on folio', source: ['docs'] },
  { code: 'order_gateway_failure', meaning: 'failed at gateway, unknown reason', source: ['docs'] },
  { code: 'technical_failure_at_gateway', meaning: 'gateway (RTA) technical issue', source: ['docs'] },
  { code: 'cancelled_by_investor', meaning: 'cancelled on investor request', source: ['docs'] },
];

const failedPresets: Preset[] = FAILURES.map(({ code, meaning, source, note, unconfirmed }) =>
  ok(
    `failed_${code}`,
    `200 Failed: ${code} (${meaning})`,
    source,
    state('failed', unconfirmed ? FRESH : SUBMITTED, { failed_at: '{{now}}', failure_code: code }),
    note,
  ),
);

const createPresets: Preset[] = [
  ok(
    'under_review',
    '200 Created in under_review (real prod response)',
    ['prod'],
    state('under_review', FRESH, { scheduled_on: '{{today}}' }),
    'The mock then moves the stored order to pending (FP review finishes within seconds in prod), so the next GET lets core-server PATCH consent.',
  ),
  ok('pending', '200 Created directly in pending (FP docs, RTA gateway)', ['docs'], state('pending', FRESH, { scheduled_on: '{{today}}' })),
  ok(
    'under_review_scheduled_tomorrow',
    '200 Created after cut-off: scheduled_on tomorrow',
    ['code', 'unverified'],
    state('under_review', FRESH, { scheduled_on: '{{tomorrow}}' }),
    'core-server shows the withdrawal as QUEUED while scheduled_on is after today.',
  ),
  invalid('amount_above_redeemable', '400 Amount above redeemable balance of the folio', 'amount', 'amount is greater than the redeemable amount of the folio'),
  invalid('amount_below_min', '400 Amount below min_withdrawal_amount', 'amount', 'amount should be greater than or equal to min_withdrawal_amount'),
  invalid('amount_not_multiple', '400 Amount not a multiple of withdrawal_multiples', 'amount', 'amount should be in multiples of withdrawal_multiples'),
  invalid('folio_not_found', '400 Folio not found for this investment account', 'folio_number', 'folio_number is not mapped to the given mf_investment_account'),
  invalid('scheme_invalid', '400 Scheme ISIN invalid or not held in folio', 'scheme', 'scheme is invalid'),
  invalid('redemption_not_allowed', '400 Redemption not allowed for scheme (redemption_allowed false)', 'scheme', 'redemption is not allowed for the scheme'),
  invalid(
    'duplicate_source_ref_id',
    '400 source_ref_id already used by another order',
    'source_ref_id',
    'source_ref_id has already been taken',
    ['docs', 'unverified'],
    'FP docs: reusing a source_ref_id fails with a validation error. Text unverified.',
  ),
  invalid('invalid_user_ip', '400 user_ip not a valid IPv4 address', 'user_ip', 'user_ip is invalid'),
  v2Error('investment_account_not_found', '404 mf_investment_account not found', 404, 'mf_investment_account not found', ['unverified'], { code: 'RESOURCE_NOT_FOUND' }),
  ...v2Failures,
];

const getPresets: Preset[] = [
  ok(
    'stored',
    '200 Current stored state (follows POST / PATCH / webhooks)',
    ['prod', 'code'],
    { '...': '{{res}}' },
    'Happy path: POST stores under_review, the mock moves it to pending, PATCH stores confirmed. Pick a state preset to force one.',
  ),
  ok(
    'under_review',
    '200 under_review (core-server marks order CONSENT_PENDING, cron retries)',
    ['prod'],
    state('under_review', FRESH),
  ),
  ok('pending', '200 pending (core-server PATCHes consent)', ['prod'], state('pending', FRESH)),
  ok('confirmed', '200 confirmed (order SUBMITTED locally)', ['prod'], state('confirmed', CONFIRMED)),
  ok(
    'confirmed_queued',
    '200 confirmed, scheduled_on tomorrow (QUEUED phase)',
    ['code', 'unverified'],
    state('confirmed', CONFIRMED, { scheduled_on: '{{tomorrow}}' }),
    'core-server shows QUEUED while scheduled_on is after today (orders after cut-off, holidays).',
  ),
  ok(
    'pending_queued',
    '200 pending, scheduled_on in 7 days (QUEUED phase, long holiday)',
    ['code', 'unverified'],
    state('pending', FRESH, { scheduled_on: '{{in_7_days}}' }),
  ),
  ok('submitted', '200 submitted to AMC (PROCESSING)', ['prod'], state('submitted', SUBMITTED)),
  ok(
    'successful',
    '200 successful with redeemed units / price / amount (PAID_OUT)',
    ['prod'],
    state('successful', SUCCESSFUL),
    'redeemed_amount echoes the order amount; redeemed_units and redeemed_price are fixed prod-like values.',
  ),
  ...failedPresets,
  ok('cancelled', '200 cancelled (NOT_ACCEPTED)', ['docs'], state('cancelled', FRESH, { cancelled_at: '{{now}}' })),
  ok('reversed', '200 reversed after success (REVERSED)', ['docs'], state('reversed', SUCCESSFUL, { reversed_at: '{{now}}' })),
  notFound,
  ...v2Failures,
];

const updatePresets: Preset[] = [
  ok('confirmed', '200 confirmed (real prod response)', ['prod'], state('confirmed', CONFIRMED), 'consent from the request (incl. otp) is echoed back, as in prod.'),
  ok('submitted', '200 submitted straight away', ['docs', 'unverified'], state('submitted', SUBMITTED)),
  {
    ...v2Error('invalid_otp', '400 Invalid OTP', 400, 'Invalid OTP', ['unverified']),
    note: 'FP only requires otp for instant redemptions; a synchronous OTP check for normal mode is unverified.',
  },
  { ...v2Error('otp_expired', '400 OTP expired', 400, 'OTP has expired', ['unverified']), note: 'Unverified, see invalid_otp.' },
  {
    ...v2Error('consent_contact_mismatch', '400 Consent email / mobile not registered on the folio', 400, 'consent email or mobile does not match the folio contact details', ['unverified'], {
      errors: [{ field: 'consent', message: 'consent_contact_mismatch' }],
    }),
    note: 'FP docs list consent_contact_mismatch as an order failure_code (order fails later, see GET presets); a synchronous 400 is unverified.',
  },
  invalid('consent_email_mismatch', '400 Consent email not registered on the folio', 'consent.email', 'email is not registered against the folio', ['docs', 'unverified']),
  invalid('consent_mobile_mismatch', '400 Consent mobile not registered on the folio', 'consent.mobile', 'mobile is not registered against the folio', ['docs', 'unverified']),
  invalid('invalid_mobile', '400 consent.mobile format invalid (7-20 digits)', 'consent.mobile', 'mobile is invalid'),
  invalid('invalid_isd_code', '400 consent.isd_code format invalid', 'consent.isd_code', 'isd_code is invalid'),
  {
    ...v2Error('not_pending', '400 Order not in pending state (cannot confirm)', 400, 'mf_redemption can be confirmed only in pending state', ['unverified']),
    note: 'Race: order still under_review, already confirmed, expired or failed. Text unverified.',
  },
  {
    ...v2Error('consent_already_set', '400 Consent already set (cannot be modified)', 400, 'consent cannot be modified once set', ['docs', 'unverified']),
    note: 'FP docs: consent cannot be modified once set. Hits the webhook / cron path that re-PATCHes without otp.',
  },
  notFound,
  ...v2Failures,
];

const EXTERNAL_REDEMPTION = {
  ...SAMPLE,
  id: 'mfr_5f4e67c32c89492d274d9cf3b2d0d439',
  old_id: 27723,
  mf_investment_account: '{{query.mf_investment_account}}',
  state: 'successful',
  amount: 290.44,
  source_ref_id: null,
  traded_on: '2026-10-09',
  scheduled_on: '2026-10-09',
  created_at: '2026-10-08T21:58:49+05:30',
  confirmed_at: '2026-10-08T21:58:58+05:30',
  submitted_at: '2026-10-08T21:58:58+05:30',
  acceptance_timestamp: '2026-10-08T21:58:58+05:30',
  succeeded_at: '2026-10-10T21:30:15+05:30',
  order_reference: '135703',
  consent: { email: 'user@example.com', isd_code: '91', mobile: '9999999999', otp: '123456' },
  redeemed_price: 774.0462,
  redeemed_units: 0.372,
  redeemed_amount: 287.94,
  redeemed_nav_date: '2026-10-09',
};

function storedAs(fields: Record<string, unknown>): unknown {
  return { object: 'list', data: { $each: '{{list}}', as: { '...': '{{item}}', ...fields } } };
}

const listPresets: Preset[] = [
  ok('from_store', '200 Redemptions the mock holds for this account', ['prod', 'code'], { object: 'list', data: '{{list}}' }),
  ok('empty', '200 No redemptions', ['docs'], { object: 'list', data: [] }),
  ok('stored_all_successful', '200 Every stored redemption now successful', ['code'], storedAs({ state: 'successful', ...SUCCESSFUL, redeemed_amount: '{{item.amount}}' })),
  ok('stored_all_submitted', '200 Every stored redemption now submitted', ['code'], storedAs({ state: 'submitted', ...SUBMITTED })),
  ok(
    'stored_all_failed',
    '200 Every stored redemption failed: folio_balance_insufficient',
    ['code'],
    storedAs({ state: 'failed', ...SUBMITTED, failed_at: '{{now}}', failure_code: 'folio_balance_insufficient' }),
  ),
  ok(
    'external_redemption',
    '200 One successful redemption placed outside the app',
    ['prod', 'unverified'],
    { object: 'list', data: [EXTERNAL_REDEMPTION] },
    'Real prod object shape (ops redeem from the FP console). core-server upserts it with no redemption order.',
  ),
  ...v2Failures,
];

const reads = [
  'id',
  'old_id',
  'state',
  'folio_number',
  'amount',
  'scheme',
  'created_at / confirmed_at / submitted_at / succeeded_at / failed_at / cancelled_at / reversed_at',
  'traded_on',
  'scheduled_on',
  'redeemed_units / redeemed_price / redeemed_amount',
  'failure_code',
];

const createRedemption: Endpoint = {
  id: 'fp.mf_redemptions.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/mf_redemptions',
  title: 'Create a redemption (one per folio part, before OTP)',
  caller: 'PurchaseService.postFpRedemption (purchase.service.ts:3109)',
  trigger: 'POST /v1/wealth/withdrawals (one call per folio chunk), POST /v1/wealth/redemptions/consent/trigger',
  reads,
  docs: 'https://fintechprimitives.com/docs/api/#create-a-mf-redemption',
  resource: { type: TYPE, op: 'create' },
  defaultPreset: 'under_review',
  presets: createPresets,
  afterSuccess: ({ object }) => {
    if (object?.state === 'under_review') saveObject(TYPE, { id: object.id, state: 'pending' });
  },
};

const getRedemption: Endpoint = {
  id: 'fp.mf_redemptions.get',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/mf_redemptions/:id',
  title: 'Fetch a redemption',
  caller: 'PurchaseService.getMfRedemptionById (purchase.service.ts:3891)',
  trigger: 'POST /v1/wealth/withdrawals/:id/verify and /redemptions/consent/verify (failed -> FAILED, pending -> PATCH, else CONSENT_PENDING), again after consent, mf_redemption.* webhooks, 6-hourly reconciliation cron',
  reads,
  docs: 'https://fintechprimitives.com/docs/api/#fetch-a-mf-redemption',
  resource: { type: TYPE, op: 'get', idFrom: 'param' },
  defaultPreset: 'stored',
  presets: getPresets,
};

const updateRedemption: Endpoint = {
  id: 'fp.mf_redemptions.update',
  flow: FLOW,
  partner: 'FP',
  method: 'PATCH',
  path: '/v2/mf_redemptions',
  title: 'Confirm a redemption with investor consent',
  caller: 'PurchaseService.updateFPRedemptionConsent (purchase.service.ts:3847)',
  trigger: 'Withdrawal OTP verify when the GET says pending (with otp); mf_redemption webhook and 6-hourly cron retries (no otp)',
  reads,
  docs: 'https://fintechprimitives.com/docs/api/#update-a-mf-redemption',
  resource: { type: TYPE, op: 'update', idFrom: 'body' },
  defaultPreset: 'confirmed',
  presets: updatePresets,
};

const listRedemptions: Endpoint = {
  id: 'fp.mf_redemptions.list',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/mf_redemptions',
  title: 'List redemptions of an investment account',
  caller: 'PurchaseService.getMfRedemptions (purchase.service.ts:2571)',
  trigger: 'Transaction history refresh and before a new withdrawal (sync); every row is upserted into fp_mf_redemptions',
  reads: ['data[]: every field of the redemption (state must be a known enum value)'],
  docs: 'https://fintechprimitives.com/docs/api/#list-all-mf-redemptions',
  resource: { type: TYPE, op: 'list', filters: { mf_investment_account: 'mf_investment_account', states: 'state', plan: 'plan' } },
  defaultPreset: 'from_store',
  presets: listPresets,
};

export const redemptionsFlow: Flow = {
  name: FLOW,
  description: 'Withdrawals: create one FP redemption per folio part, confirm it with consent, then track it to payout.',
  resources: [{ type: TYPE, idPrefix: 'mfr_', oldId: true, sample: SAMPLE }],
  endpoints: [createRedemption, getRedemption, updateRedemption, listRedemptions],
};
