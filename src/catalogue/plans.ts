import { rateLimited, v2Error, v2Failures } from './common.ts';
import type { Endpoint, Flow, Preset, Source } from './types.ts';

const DOCS = 'https://fintechprimitives.com/docs/api/#mf-purchase-plans';

/** Template dates cannot do arithmetic, so end dates are fixed: prod daily plan started 2026-10-14 with 1199 installments ends 2030-01-25. */
const DAILY_END_DATE = '2030-01-25';
const MONTHLY_END_DATE = '2126-08-20';

function ok(id: string, label: string, source: Source[], body: unknown, note?: string): Preset {
  return { id, label, source, status: 200, body, note };
}

/** The stored plan with `overrides` applied. */
function plan(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { '...': '{{res}}', ...overrides };
}

const active = {
  state: 'active',
  activated_at: '{{now}}',
  start_date: '{{tomorrow}}',
  end_date: DAILY_END_DATE,
  next_installment_date: '{{tomorrow}}',
  previous_installment_date: null,
  remaining_installments: '{{res.number_of_installments}}',
  cancelled_at: null,
  cancellation_scheduled_on: null,
  cancellation_code: null,
  auto_cancelled: null,
  failed_at: null,
  reason: null,
};

/** Not yet activated: no schedule dates, as in the prod created / review_completed objects. */
const notActivated = {
  activated_at: null,
  start_date: null,
  end_date: null,
  next_installment_date: null,
  previous_installment_date: null,
  failed_at: null,
  cancelled_at: null,
  reason: null,
};

function failed(reason: string | null): Record<string, unknown> {
  return plan({
    state: 'failed',
    failed_at: '{{now}}',
    reason,
    activated_at: null,
    start_date: '{{tomorrow}}',
    end_date: null,
    next_installment_date: null,
    previous_installment_date: null,
    remaining_installments: null,
  });
}

function cancelled(code: unknown, reason: unknown = null, autoCancelled = false): Record<string, unknown> {
  return plan({
    state: 'cancelled',
    cancelled_at: '{{now}}',
    cancellation_code: code,
    cancellation_scheduled_on: null,
    auto_cancelled: autoCancelled,
    reason,
  });
}

/** FP cancellation codes (docs list = core-server PurchasePlanCancellationCode) with prod counts mirrored on investment_orders. */
const USER_CANCELLATION_CODES: Array<[string, string, number]> = [
  ['invest_later', 'investor chose to invest later', 138],
  ['amount_not_available', 'investor does not have the amount / bank debit issues', 64],
  ['custom_reason', 'free-text reason typed by the investor', 36],
  ['switch_to_other_scheme', 'investor switching to another scheme', 27],
  ['investment_returns_not_as_expected', 'returns not as expected', 27],
  ['investment_goal_complete', 'investment goal achieved early', 20],
  ['exit_load_not_as_expected', 'not satisfied with exit load', 14],
  ['fund_manager_changed', 'not satisfied with fund manager change', 8],
  ['customer_support_not_satisfactory', 'distributor service not satisfactory', 7],
  ['mandate_not_ready', 'mandate not approved / not created', 5],
  ['amc_support_not_satisfactory', 'AMC service not satisfactory', 4],
];

const notFound = v2Error('not_found', '404 Purchase plan not found', 404, 'resource not found', ['docs', 'unverified'], { code: 'RESOURCE_NOT_FOUND' });

const sample: Record<string, unknown> = {
  id: 'mfpp_4e4bdb9c1ea73b9d15c6a2d80f01367e',
  euin: 'E123456',
  state: 'created',
  amount: 30,
  object: 'mf_purchase_plan',
  reason: null,
  scheme: 'INF109K01761',
  consent: { otp: null, email: null, mobile: null, isd_code: null },
  gateway: 'ondc',
  partner: null,
  purpose: null,
  user_ip: '10.0.0.1',
  end_date: null,
  failed_at: null,
  frequency: 'calendar_day_daily',
  server_ip: null,
  created_at: '2026-10-13T10:26:48+05:30',
  start_date: null,
  systematic: true,
  activated_at: null,
  cancelled_at: null,
  completed_at: null,
  folio_number: null,
  initiated_by: null,
  initiated_via: null,
  source_ref_id: null,
  auto_cancelled: null,
  payment_method: 'mandate',
  payment_source: '4285',
  installment_day: null,
  cancellation_code: null,
  mf_folio_input_detail: null,
  mf_investment_account: 'mfia_c2852de83bb5e296b991b990d6264f5e',
  next_installment_date: null,
  number_of_installments: 1199,
  remaining_installments: null,
  sub_partner_license_code: null,
  cancellation_scheduled_on: null,
  previous_installment_date: null,
  requested_activation_date: null,
  auto_generate_installments: true,
  external_investment_account_id: null,
};

// ---------- POST /v2/mf_purchase_plans ----------

const createPresets: Preset[] = [
  ok(
    'created',
    '200 Created (state created, FP reviews asynchronously)',
    ['prod', 'docs'],
    plan({ state: 'created', ...notActivated, remaining_installments: null }),
    'core-server saves the plan row and then polls GET at 2/3/5/8/12 s until review_completed / confirmed / active / failed.',
  ),
  ok(
    'review_completed_immediately',
    '200 Review already completed in the create response',
    ['docs'],
    plan({ state: 'review_completed', ...notActivated, remaining_installments: '{{res.number_of_installments}}' }),
    'The FP docs example create response for an ondc plan is already review_completed. core-server still GETs before PATCHing consent.',
  ),
  ok(
    'failed_immediately',
    '200 Failed in the create response',
    ['unverified'],
    failed('Purchase plan validation failed at gateway'),
    'Docs say review failures arrive asynchronously; this checks core-server stores a failed plan from create and fails the order on the next GET.',
  ),
  v2Error(
    'folio_correspondence_address_missing',
    '400 folio_defaults.correspondence_address is mandatory (87 in 7 days of prod)',
    400,
    'folio_defaults.correspondence_address is mandatory to create fresh mf_purchase order/plan',
    ['prod'],
  ),
  v2Error(
    'installment_day_invalid',
    '400 installment_day invalid for monthly plan (wording unverified)',
    400,
    'installment_day is invalid for the given frequency',
    ['docs', 'unverified'],
  ),
  v2Error(
    'installment_day_not_allowed_daily',
    '400 installment_day must be null for daily plans (wording unverified)',
    400,
    'installment_day should be null for frequency daily',
    ['docs', 'unverified'],
  ),
  v2Error(
    'number_of_installments_below_minimum',
    '400 number_of_installments below scheme minimum (wording unverified)',
    400,
    'number_of_installments should be greater than or equal to min_installments of the scheme',
    ['docs', 'unverified'],
  ),
  v2Error(
    'amount_below_sip_minimum',
    '400 Amount below SIP minimum / not a multiple (wording unverified)',
    400,
    'amount should be in multiples of sip_multiples and between min_sip_amount and max_sip_amount',
    ['docs', 'unverified'],
  ),
  v2Error(
    'payment_source_mandate_not_approved',
    '400 payment_source mandate is not approved (wording unverified)',
    400,
    'payment_source should be an approved mandate',
    ['docs', 'unverified'],
  ),
  v2Error(
    'frequency_not_enabled',
    '400 calendar_day_daily not enabled for this tenant (wording unverified)',
    400,
    'frequency calendar_day_daily is not supported',
    ['docs', 'unverified'],
  ),
  v2Error(
    'investment_account_not_found',
    '404 mf_investment_account not found (wording unverified)',
    404,
    'No mf_investment_account found with given input',
    ['unverified'],
    { code: 'RESOURCE_NOT_FOUND' },
  ),
  ...v2Failures,
];

// ---------- GET /v2/mf_purchase_plans/:id ----------

const getFailures = v2Failures.map((preset) =>
  preset.id === rateLimited.id
    ? {
        ...preset,
        label: '429 API rate limit exceeded (2,217 in 7 days of prod, 2nd most common prod failure)',
        note: 'Hit mostly by the 2 AM MandateReconciliationJob. core-server throws "Get purchase plan by id failed"; the review poll just retries on the next delay.',
      }
    : preset,
);

const getPresets: Preset[] = [
  ok(
    'active',
    '200 Active daily SIP, first installment tomorrow (order becomes ORDER_PLACED)',
    ['prod', 'docs'],
    plan(active),
    'Default skips the consent PATCH. To exercise it, run a sequence: review_completed, then active.',
  ),
  ok(
    'review_completed',
    '200 Review completed (core-server PATCHes consent + confirmed)',
    ['prod', 'docs'],
    plan({ state: 'review_completed', ...notActivated, remaining_installments: '{{res.number_of_installments}}' }),
    '30 plans sit in this state in prod. Sticky if left active: every later GET (webhook, 2 AM job) also sees review_completed.',
  ),
  ok(
    'created',
    '200 Still created (core-server keeps waiting, order stays pending)',
    ['prod', 'docs'],
    plan({ state: 'created', ...notActivated, remaining_installments: null }),
    'After 5 polls core-server gives up and waits for the plan webhook.',
  ),
  ok('confirmed', '200 Confirmed (order becomes ORDER_PLACED)', ['docs', 'code'], plan({ state: 'confirmed', ...notActivated, remaining_installments: '{{res.number_of_installments}}' })),
  ok(
    'submitted',
    '200 Submitted to gateway (placed in sync; placement poll keeps waiting)',
    ['docs', 'code'],
    plan({ state: 'submitted', ...notActivated, remaining_installments: '{{res.number_of_installments}}' }),
    'submitted is not a placement-decidable state, but the plan-state to order-status sync maps it to placed.',
  ),
  ok(
    'active_monthly',
    '200 Active monthly SIP on installment_day, first installment in 7 days',
    ['prod', 'docs'],
    plan({
      ...active,
      frequency: 'monthly',
      installment_day: '{{res.installment_day}}',
      start_date: '{{in_7_days}}',
      end_date: MONTHLY_END_DATE,
      next_installment_date: '{{in_7_days}}',
    }),
    'core-server copies start_date onto the order (and logs a warning when it differs). Edit start_date to match installment_day if needed.',
  ),
  ok(
    'active_mid_life',
    '200 Active mid-life: last installment yesterday, next tomorrow',
    ['prod'],
    plan({
      ...active,
      activated_at: '{{res.activated_at}}',
      start_date: '{{res.start_date}}',
      end_date: '{{res.end_date}}',
      previous_installment_date: '{{yesterday}}',
      remaining_installments: 1150,
    }),
    'Keeps stored activated_at/start_date (pick "active" first). Upcoming installment shown = next_installment_date.',
  ),
  ok(
    'active_installment_today',
    "200 Active: today's installment already generated",
    ['prod', 'code'],
    plan({
      ...active,
      activated_at: '{{res.activated_at}}',
      start_date: '{{res.start_date}}',
      end_date: '{{res.end_date}}',
      previous_installment_date: '{{today}}',
      remaining_installments: 1149,
    }),
    'previous_installment_date >= today, so core-server shows today (not next_installment_date) as the upcoming installment.',
  ),
  ok(
    'cancellation_scheduled',
    '200 Active with cancellation scheduled for tomorrow',
    ['docs', 'unverified'],
    plan({ ...active, activated_at: '{{res.activated_at}}', cancellation_scheduled_on: '{{tomorrow}}', cancellation_code: 'invest_later' }),
    'Still running for core-server: it does not read cancellation_scheduled_on.',
  ),
  ok(
    'completed',
    '200 Completed: all installments generated (terminal)',
    ['docs'],
    plan({ state: 'completed', completed_at: '{{now}}', next_installment_date: null, previous_installment_date: '{{yesterday}}', remaining_installments: 0 }),
  ),
  ok(
    'successful',
    '200 Successful (terminal, order placed)',
    ['code', 'unverified'],
    plan({ state: 'successful', completed_at: '{{now}}', next_installment_date: null, remaining_installments: 0 }),
    'In core-server PurchasePlanState and the DB enum but never seen from FP.',
  ),
  ok(
    'failed',
    '200 Failed: review rejected by gateway (order fails with this reason)',
    ['prod'],
    failed('Purchase plan rejected by gateway'),
    '118 failed webhooks in prod; the real reason text is masked in our data, so this wording is a placeholder. Edit it freely.',
  ),
  ok(
    'failed_no_reason',
    '200 Failed with reason null (order fails with "Purchase plan creation failed")',
    ['code'],
    failed(null),
  ),
  ok(
    'failed_correspondence_address',
    '200 Failed: folio correspondence address missing',
    ['unverified'],
    failed('folio_defaults.correspondence_address is mandatory to create fresh mf_purchase order/plan'),
    'Same text as the prod 400 on create, arriving asynchronously instead.',
  ),
  ok('failed_mandate_not_active', '200 Failed: mandate is not active', ['unverified'], failed('Mandate is not active'), 'Text borrowed from prod payment failed_reason for inactive_mandate.'),
  ok(
    'failed_amount_limits',
    '200 Failed: amount outside SIP limits',
    ['docs', 'unverified'],
    failed('amount should be in multiples of sip_multiples and between min_sip_amount and max_sip_amount'),
  ),
  ok('failed_kyc_incomplete', '200 Failed: investor PAN KYC incomplete', ['unverified'], failed('PAN KYC is incomplete'), 'pan_kyc_incomplete is a prod mf_purchase failure_code (17).'),
  ok('failed_amc_inactive', '200 Failed: scheme / AMC not accepting subscriptions', ['unverified'], failed('AMC is inactive for this scheme'), 'amc_inactive is a prod mf_purchase failure_code (7).'),
  ...USER_CANCELLATION_CODES.map(([code, meaning, count]) =>
    ok(
      `cancelled_${code}`,
      `200 Cancelled: ${code} (${meaning})`,
      ['prod', 'docs'],
      cancelled(code, code === 'custom_reason' ? 'Not needed anymore' : null),
      `${count} prod orders cancelled with this code. core-server stamps cancelled_at and syncs the order to cancelled.`,
    ),
  ),
  ok(
    'cancelled_auto_consecutive_failures',
    '200 Auto-cancelled: consecutive_failed_installment_limit_exceeded',
    ['docs'],
    cancelled('consecutive_failed_installment_limit_exceeded', null, true),
    'SEBI limit (3 for daily/monthly). Not in core-server PurchasePlanCancellationCode; prod has only seen auto_cancelled false/null.',
  ),
  ok(
    'cancelled_before_activation',
    '200 Cancelled while still created (never activated)',
    ['docs'],
    plan({ ...notActivated, state: 'cancelled', cancelled_at: '{{now}}', cancellation_code: 'invest_later', auto_cancelled: false }),
  ),
  ok('stored', '200 Plan exactly as the mock last stored it', ['code'], plan(), 'Echoes whatever create / PATCH / cancel / earlier GETs left behind.'),
  notFound,
  ...getFailures,
];

// ---------- PATCH /v2/mf_purchase_plans ----------

const patchPresets: Preset[] = [
  ok(
    'confirmed',
    '200 Confirmed with consent (order becomes ORDER_PLACED)',
    ['docs', 'code'],
    plan({ state: 'confirmed' }),
    'consent from the request is stored on the plan. core-server marks the order placed whatever state comes back.',
  ),
  ok('submitted', '200 Submitted to gateway straight away', ['docs'], plan({ state: 'submitted' })),
  ok('active_immediately', '200 Active straight away', ['docs', 'unverified'], plan(active)),
  v2Error(
    'not_review_completed',
    '400 Plan is not in review_completed state (wording unverified)',
    400,
    'Plan can be confirmed only when it is in review_completed state',
    ['docs', 'unverified'],
  ),
  v2Error('consent_missing', '400 consent is mandatory to confirm (wording unverified)', 400, 'consent is mandatory to confirm the plan', ['docs', 'unverified']),
  v2Error('consent_already_set', '400 consent cannot be modified once set (wording unverified)', 400, 'consent cannot be modified once set', ['docs', 'unverified']),
  v2Error(
    'mandate_not_approved',
    '400 payment_source mandate is not APPROVED (wording unverified)',
    400,
    'An approved mandate must be added as payment_source before confirming the plan',
    ['docs', 'unverified'],
  ),
  v2Error('plan_immutable', '400 Plan is cancelled / failed and cannot be modified (wording unverified)', 400, 'Plan cannot be modified in its current state', ['docs', 'unverified']),
  notFound,
  ...v2Failures,
];

// ---------- GET /v2/mf_purchase_plans ----------

const listPresets: Preset[] = [
  ok('from_store', '200 Plans stored by the mock (filtered by account / states)', ['docs', 'code'], { object: 'list', data: '{{list}}' }),
  ok('empty', '200 Empty list', ['docs'], { object: 'list', data: [] }, 'core-server falls back to local plan states.'),
  ok(
    'all_active',
    '200 Stored plans, all shown active',
    ['code'],
    { object: 'list', data: { $each: '{{list}}', as: { '...': '{{item}}', state: 'active', cancelled_at: null, cancellation_code: null } } },
    'Not stored: only this list response changes.',
  ),
  ...v2Failures.map((preset) => ({ ...preset, note: preset.note ?? 'core-server logs a warning and degrades to local plan state.' })),
];

// ---------- POST /v2/mf_purchase_plans/cancel ----------

const cancelPresets: Preset[] = [
  ok(
    'cancelled',
    '200 Cancelled now (code and reason from the request)',
    ['prod', 'docs'],
    cancelled('{{req.cancellation_code}}', '{{req.cancellation_reason}}'),
    'core-server stores cancelled_at and emits WEALTH_PURCHASE_PLAN_CANCELLED.',
  ),
  ok(
    'cancellation_scheduled',
    '200 Cancellation scheduled for tomorrow (plan still active)',
    ['docs', 'unverified'],
    plan({ state: 'active', cancelled_at: null, cancellation_scheduled_on: '{{tomorrow}}', cancellation_code: '{{req.cancellation_code}}' }),
    'cancelled_at is null, so core-server marks its own row cancelled with the current time anyway.',
  ),
  v2Error('already_cancelled', '400 Plan already cancelled (wording unverified)', 400, 'Plan is already cancelled', ['docs', 'unverified']),
  v2Error(
    'not_cancellable_state',
    '400 Plan in failed / completed state cannot be cancelled (wording unverified)',
    400,
    'Plan cannot be cancelled in its current state',
    ['docs', 'unverified'],
  ),
  v2Error('invalid_cancellation_code', '400 Invalid cancellation_code (wording unverified)', 400, 'cancellation_code is invalid', ['docs', 'unverified']),
  v2Error(
    'cancellation_reason_required',
    '400 cancellation_reason required for custom_reason (wording unverified)',
    400,
    'cancellation_reason is mandatory when cancellation_code is custom_reason',
    ['docs', 'code', 'unverified'],
  ),
  v2Error(
    'cancellation_reason_not_allowed',
    '400 cancellation_reason allowed only with custom_reason (wording unverified)',
    400,
    'cancellation_reason is accepted only when cancellation_code is custom_reason',
    ['docs', 'unverified'],
  ),
  notFound,
  ...v2Failures,
].map((preset) => (preset.status >= 400 && !preset.note ? { ...preset, note: 'core-server throws "Cancel purchase plan failed"; the app gets a 500.' } : preset));

const planReads = [
  'id',
  'state',
  'reason',
  'failed_at',
  'cancelled_at',
  'activated_at',
  'start_date',
  'previous_installment_date',
  'next_installment_date',
  'mf_investment_account',
  'scheme',
  'amount',
  'frequency',
];

const createPlan: Endpoint = {
  id: 'fp.mf_purchase_plans.create',
  flow: 'SIP plans',
  partner: 'FP',
  method: 'POST',
  path: '/v2/mf_purchase_plans',
  title: 'Create SIP purchase plan',
  caller: 'PurchaseService.createPurchasePlanForOrder (fintech-primitives/services/purchase.service.ts:1024)',
  trigger: 'Consent verify (POST /v1/wealth/investment-order/:id/consent/verify), mandate approved event, 2 AM MandateReconciliationJob',
  reads: ['id', 'state'],
  docs: DOCS,
  resource: { type: 'mf_purchase_plan', op: 'create' },
  defaultPreset: 'created',
  presets: createPresets,
};

const getPlan: Endpoint = {
  id: 'fp.mf_purchase_plans.get',
  flow: 'SIP plans',
  partner: 'FP',
  method: 'GET',
  path: '/v2/mf_purchase_plans/:id',
  title: 'Fetch SIP purchase plan',
  caller: 'PurchaseService.getPurchasePlanById (fintech-primitives/services/purchase.service.ts:4927)',
  trigger: 'Polled after create (2/3/5/8/12 s), mf_purchase_plan webhook, 2 AM reconciliation, investment-order detail',
  reads: planReads,
  docs: DOCS,
  resource: { type: 'mf_purchase_plan', op: 'get', idFrom: 'param' },
  defaultPreset: 'active',
  presets: getPresets,
};

const confirmPlan: Endpoint = {
  id: 'fp.mf_purchase_plans.update',
  flow: 'SIP plans',
  partner: 'FP',
  method: 'PATCH',
  path: '/v2/mf_purchase_plans',
  title: 'Confirm SIP plan with consent',
  caller: 'PurchaseService.completePurchasePlanPlacement (fintech-primitives/services/purchase.service.ts:1175)',
  trigger: 'Plan GET returned review_completed (placement poll or plan webhook)',
  reads: ['id', 'state'],
  docs: DOCS,
  resource: { type: 'mf_purchase_plan', op: 'update', idFrom: 'body' },
  defaultPreset: 'confirmed',
  presets: patchPresets,
};

const listPlans: Endpoint = {
  id: 'fp.mf_purchase_plans.list',
  flow: 'SIP plans',
  partner: 'FP',
  method: 'GET',
  path: '/v2/mf_purchase_plans',
  title: 'List SIP purchase plans',
  caller: 'PurchaseService.getAllPurchasePlans (fintech-primitives/services/purchase.service.ts:468) via loadLivePurchasePlansById',
  trigger: 'GET /v1/wealth/investment-order (investment order list)',
  reads: ['data[].id', ...planReads.filter((field) => field !== 'id').map((field) => `data[].${field}`)],
  docs: DOCS,
  resource: { type: 'mf_purchase_plan', op: 'list', filters: { mf_investment_account: 'mf_investment_account', states: 'state' } },
  defaultPreset: 'from_store',
  presets: listPresets,
};

const cancelPlan: Endpoint = {
  id: 'fp.mf_purchase_plans.cancel',
  flow: 'SIP plans',
  partner: 'FP',
  method: 'POST',
  path: '/v2/mf_purchase_plans/cancel',
  title: 'Cancel SIP purchase plan',
  caller: 'PurchaseService.cancelPurchasePlan (fintech-primitives/services/purchase.service.ts:4685)',
  trigger: 'POST /v1/wealth/investment-order/:id/cancel',
  reads: ['cancelled_at'],
  docs: DOCS,
  resource: { type: 'mf_purchase_plan', op: 'action', idFrom: 'body' },
  defaultPreset: 'cancelled',
  presets: cancelPresets,
};

export const plansFlow: Flow = {
  name: 'SIP plans',
  description: 'FP mf_purchase_plans: create the SIP, wait for review, confirm with consent, track its state and cancel it.',
  resources: [{ type: 'mf_purchase_plan', idPrefix: 'mfpp_', sample }],
  endpoints: [createPlan, getPlan, confirmPlan, listPlans, cancelPlan],
};
