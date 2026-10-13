import { saveObject } from '../engine/store.ts';
import { istTimestamp } from '../engine/time.ts';
import { v2Error, v2Failures } from './common.ts';
import type { Endpoint, Flow, Preset, Source } from './types.ts';

const FLOW = 'Lumpsum purchase';
const DOCS = 'https://fintechprimitives.com/docs/api/#mf-purchases';

function preset(id: string, label: string, source: Source[], body: unknown, note?: string): Preset {
  return { id, label, source, status: 200, body, note };
}

/** The stored order with `overrides` applied. */
function order(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { '...': '{{res}}', ...overrides };
}

/** Stable per order, so repeated polls and the payment flow see the same exchange reference. */
const ORDER_REFERENCE = '1{{res.old_id}}';

const submitted = {
  state: 'submitted',
  submitted_at: '{{now}}',
  acceptance_timestamp: '{{now}}',
  order_reference: ORDER_REFERENCE,
};

const successful = {
  state: 'successful',
  submitted_at: '{{now}}',
  order_reference: ORDER_REFERENCE,
  traded_on: '{{today}}',
  allotted_nav_date: '{{today}}',
  allotted_units: 6.415,
  purchased_price: 779.4521,
  purchased_amount: '{{res.amount}}',
  folio_number: '12345678',
  succeeded_at: '{{now}}',
};

/** failure_code values seen in fp_mf_purchases (prod), plus payment_failure from FP docs. */
const FAILURE_CODES: Array<[string, string, Source[], string?]> = [
  ['order_expiry', 'order expired before payment arrived (most common)', ['prod']],
  ['insufficient_funds', 'mandate debit bounced for insufficient funds', ['prod']],
  ['inactive_mandate', 'mandate not active', ['prod']],
  ['mandate_cancelled', 'mandate cancelled', ['prod']],
  ['others', 'generic failure', ['prod', 'docs']],
  ['order_failure_at_gateway', 'ONDC gateway rejected the order', ['prod', 'docs']],
  ['fp_payment_url_unused', 'payment link never opened', ['prod']],
  ['bank_downtime', 'bank or wallet gateway down', ['prod']],
  ['investor_bank_declined', 'investor bank declined the debit', ['prod']],
  ['pan_kyc_incomplete', 'PAN KYC incomplete at the AMC', ['prod']],
  ['pg_server_error', 'payment gateway error', ['prod']],
  ['risk_check_failed', 'risk / fraud checks declined the payment', ['prod']],
  ['fp_payment_expired', 'payment expired by FP for inactivity', ['prod']],
  ['late_authorised_refunded', 'bank authorised late, money refunded', ['prod']],
  ['amc_inactive', 'AMC not accepting orders', ['prod']],
  ['upi_app_unavailable', 'UPI app unavailable', ['prod']],
  ['pg_payment_expired', 'payment not completed in time', ['prod']],
  ['tpv_failed', 'paid from a different bank account (third-party validation)', ['prod']],
  ['folio_contact_already_in_use', 'folio contact details already used by another investor', ['prod']],
  ['pg_timeout', 'payment gateway timed out', ['prod']],
  ['822007', 'raw numeric gateway code', ['prod'], 'A raw numeric code leaked through once in prod; exercises unknown failure_code handling.'],
  ['payment_failure', 'payment failed (retryable per FP docs)', ['docs'], 'Documented by FP but never seen in prod.'],
];

const failedPresets: Preset[] = FAILURE_CODES.map(([code, meaning, source, note]) =>
  preset(
    `failed_${code}`,
    `200 Purchase failed: ${code} (${meaning})`,
    source,
    order({ state: 'failed', failure_code: code, failed_at: '{{now}}' }),
    note ?? 'core-server marks the investment order ORDER_FAILED with this failure_code as the reason.',
  ),
);

const notFound = v2Error('not_found', '404 No order found with given input', 404, 'No order found with given input', ['prod']);

const getPresets: Preset[] = [
  preset('under_review', '200 Under review at ONDC (core-server keeps polling 2/3/5/8/12 s)', ['prod'], order({ state: 'under_review' })),
  preset(
    'pending',
    '200 Pending: reviewed, waiting for consent and confirmation',
    ['prod', 'docs'],
    order({ state: 'pending' }),
    'core-server proceeds to the consent PATCH and the confirm PATCH.',
  ),
  preset(
    'confirmed',
    '200 Confirmed, not yet submitted (core-server waits for submitted before creating the payment)',
    ['prod'],
    order({ state: 'confirmed', confirmed_at: '{{now}}' }),
  ),
  preset(
    'submitted',
    '200 Submitted to the exchange with order_reference (payable)',
    ['prod'],
    order(submitted),
    'Happy path: core-server treats submitted and successful as payable and creates the payment with old_id.',
  ),
  preset('successful', '200 Successful: units allotted', ['prod'], order(successful)),
  ...failedPresets,
  preset('cancelled', '200 Cancelled before processing', ['docs'], order({ state: 'cancelled', cancelled_at: '{{now}}' })),
  preset(
    'reversed',
    '200 Reversed: a successful order reversed by the gateway',
    ['docs'],
    order({ ...successful, state: 'reversed', reversed_at: '{{now}}' }),
  ),
  preset(
    'successful_with_failure_code',
    '200 Successful but failure_code bank_downtime and failed_at still set',
    ['prod'],
    order({ ...successful, failure_code: 'bank_downtime', failed_at: '{{now}}' }),
    'Real prod oddity (1 order): the order failed, then succeeded, and FP left the failure fields behind.',
  ),
  notFound,
  ...v2Failures,
];

const createPresets: Preset[] = [
  preset(
    'under_review',
    '200 Created in under_review (ONDC gateway)',
    ['prod'],
    order({ state: 'under_review', scheduled_on: '{{today}}', server_ip: '10.0.0.1' }),
  ),
  preset(
    'additional_purchase',
    '200 Created as additional_purchase into an existing folio',
    ['prod'],
    order({ state: 'under_review', type: 'additional_purchase', scheduled_on: '{{today}}', server_ip: '10.0.0.1' }),
    'FP sets type additional_purchase when folio_number is sent (68% of prod orders).',
  ),
  preset(
    'pending_rta',
    '200 Created in pending (rta gateway skips review)',
    ['docs'],
    order({ state: 'pending', gateway: 'rta', scheduled_on: '{{today}}', server_ip: '10.0.0.1' }),
    'Never seen in prod (all orders are ondc). core-server skips the review poll and goes straight to consent.',
  ),
  v2Error(
    'correspondence_address_missing',
    '400 folio_defaults.correspondence_address is mandatory',
    400,
    'folio_defaults.correspondence_address is mandatory to create fresh mf_purchase order/plan',
    ['prod'],
  ),
  v2Error(
    'amount_below_minimum',
    '400 Amount below the scheme minimum',
    400,
    'amount should be greater than or equal to min_initial_investment',
    ['docs', 'unverified'],
  ),
  v2Error('amount_above_maximum', '400 Amount above the scheme maximum', 400, 'amount should be less than or equal to max_initial_investment', [
    'docs',
    'unverified',
  ]),
  v2Error('amount_not_multiple', '400 Amount not a multiple of the scheme step', 400, 'amount should be in multiples of initial_investment_multiples', [
    'docs',
    'unverified',
  ]),
  v2Error('scheme_invalid', '400 Scheme not found or not purchasable', 400, 'scheme is invalid or not allowed for purchase', ['docs', 'unverified']),
  v2Error('duplicate_source_ref_id', '400 Duplicate source_ref_id', 400, 'source_ref_id has already been used', ['docs', 'unverified']),
  ...v2Failures,
];

const patchPresets: Preset[] = [
  preset(
    'applied',
    '200 Change applied (consent saved, or state set to confirmed)',
    ['prod'],
    order(),
    'Echoes the order with the request applied, so it serves both PATCH calls. core-server reads state from the confirm call.',
  ),
  preset('consent_saved', '200 Consent saved, order stays pending', ['prod', 'docs'], order({ state: 'pending' })),
  preset('confirmed', '200 Confirmed (confirmed_at set)', ['prod'], order({ state: 'confirmed', confirmed_at: '{{now}}' })),
  preset(
    'confirmed_and_submitted',
    '200 Confirm returns an order already submitted',
    ['unverified'],
    order({ ...submitted, confirmed_at: '{{now}}' }),
    'In prod the order was submitted 1 s after confirm; FP returning it already submitted is plausible but unseen.',
  ),
  v2Error(
    'consent_and_state_together',
    '400 consent and state cannot be updated together (ONDC)',
    400,
    'consent and state cannot be updated together for ondc orders',
    ['docs', 'unverified'],
  ),
  v2Error('consent_already_set', '400 Consent already set and cannot be modified', 400, 'consent cannot be modified once set', ['docs', 'unverified']),
  v2Error(
    'consent_mismatch',
    "400 Consent email / mobile do not match the investor's records",
    400,
    'consent details do not match with the investor contact details',
    ['docs', 'unverified'],
  ),
  v2Error('invalid_isd_code', '400 Invalid consent.isd_code', 400, 'consent.isd_code is invalid', ['docs', 'unverified']),
  v2Error(
    'not_confirmable',
    '400 Order is not in a confirmable state',
    400,
    'mf_purchase cannot be confirmed in its current state',
    ['docs', 'unverified'],
  ),
  { ...notFound, source: ['unverified'], label: '404 No order found with given input (PATCH)' },
  ...v2Failures,
];

/** Every stored order mapped with `overrides`. */
function listOf(overrides: Record<string, unknown>): unknown {
  return { object: 'list', data: { $each: '{{list}}', as: { '...': '{{item}}', ...overrides } } };
}

const listPresets: Preset[] = [
  {
    id: 'from_store',
    label: '200 Orders the mock holds for this account (filtered by plan / states)',
    source: ['prod'],
    status: 200,
    body: { object: 'list', data: { $each: '{{list}}', as: '{{item}}' } },
    note: 'Ledger sweep sends states=pending,confirmed,submitted; first-installment lookup sends plan= and states=successful.',
  },
  { id: 'empty', label: '200 No orders', source: ['prod'], status: 200, body: { object: 'list', data: [] } },
  {
    id: 'all_successful',
    label: '200 Every stored order shown as successful',
    source: ['prod'],
    status: 200,
    body: listOf({ state: 'successful', order_reference: '1{{item.old_id}}', succeeded_at: '{{now}}', traded_on: '{{today}}', allotted_nav_date: '{{today}}' }),
    note: 'Not filtered by the states query beyond what the store already matched.',
  },
  {
    id: 'all_failed_order_expiry',
    label: '200 Every stored order shown as failed (order_expiry)',
    source: ['prod'],
    status: 200,
    body: listOf({ state: 'failed', failure_code: 'order_expiry', failed_at: '{{now}}' }),
  },
  v2Error(
    'states_under_review_rejected',
    '400 states filter includes under_review',
    400,
    'states must be one of [pending, confirmed, submitted, successful, failed, cancelled, reversed]',
    ['code', 'unverified'],
  ),
  ...v2Failures,
];

const createMfPurchase: Endpoint = {
  id: 'fp.mf_purchases.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/mf_purchases',
  title: 'Create lumpsum purchase order',
  caller: 'PurchaseService.createMfPurchaseForOrder (purchase.service.ts:784)',
  trigger: 'POST /v1/wealth/investment-order/:id/consent/verify (placeConsentedOrder), GET payment-url, mandate reconciliation backstop cron',
  reads: ['id', 'old_id', 'state', 'amount', 'scheme', 'folio_number', 'scheduled_on', 'created_at'],
  docs: DOCS,
  resource: { type: 'mf_purchase', op: 'create' },
  defaultPreset: 'under_review',
  presets: createPresets,
};

const getMfPurchase: Endpoint = {
  id: 'fp.mf_purchases.get',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/mf_purchases/:id',
  title: 'Fetch purchase order',
  caller: 'PurchaseService.getMfPurchaseById (purchase.service.ts:3978)',
  trigger: 'Review poll after create (2/3/5/8/12 s), submitted poll before payment, payment-url, mf_purchase.* webhooks',
  reads: ['state', 'failure_code', 'old_id', 'order_reference', 'allotted_units', 'purchased_price', 'purchased_amount', 'traded_on', 'succeeded_at', 'failed_at', 'confirmed_at'],
  docs: DOCS,
  resource: { type: 'mf_purchase', op: 'get', idFrom: 'param' },
  defaultPreset: 'submitted',
  presets: getPresets,
};

const updateMfPurchase: Endpoint = {
  id: 'fp.mf_purchases.update',
  flow: FLOW,
  partner: 'FP',
  method: 'PATCH',
  path: '/v2/mf_purchases',
  title: 'Add consent, then confirm the order (two calls)',
  caller: 'PurchaseService.applyConsentToMfPurchase (purchase.service.ts:944) and confirmMfPurchase (purchase.service.ts:964)',
  trigger: 'Right after the order leaves under_review in completeLumpsumPurchasePlacement',
  reads: ['state'],
  docs: DOCS,
  resource: { type: 'mf_purchase', op: 'update', idFrom: 'body' },
  defaultPreset: 'applied',
  presets: patchPresets,
  afterSuccess: ({ request, object }) => {
    if (request.state === 'confirmed' && object && !object.confirmed_at) saveObject('mf_purchase', { id: object.id, confirmed_at: istTimestamp() });
  },
};

const listMfPurchases: Endpoint = {
  id: 'fp.mf_purchases.list',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/mf_purchases',
  title: 'List purchase orders',
  caller: 'PurchaseService.getMfPurchases (purchase.service.ts:1449)',
  trigger: 'GET /v1/wealth/transactions, purchase ledger sweep (states=pending,confirmed,submitted), SIP first-installment lookup (plan=)',
  reads: ['data[].id', 'data[].state', 'data[].old_id', 'data[].plan', 'data[].amount', 'data[].failure_code', 'data[].scheduled_on'],
  docs: DOCS,
  resource: { type: 'mf_purchase', op: 'list', filters: { mf_investment_account: 'mf_investment_account', plan: 'plan', states: 'state' } },
  defaultPreset: 'from_store',
  presets: listPresets,
};

export const purchasesFlow: Flow = {
  name: FLOW,
  description: 'One-time (lumpsum) mutual fund purchase on the ONDC gateway: create, review poll, consent, confirm, list.',
  resources: [
    {
      type: 'mf_purchase',
      idPrefix: 'mfp_',
      oldId: true,
      sample: {
        object: 'mf_purchase',
        id: 'mfp_cea43949a4be47f1a14e96c70b379122',
        old_id: 29841,
        mf_investment_account: 'mfia_1a4ec5ab037131a6a130c6c9d2fb032c',
        folio_number: null,
        state: 'under_review',
        amount: 5000,
        gateway: 'ondc',
        traded_on: null,
        scheduled_on: '2026-10-13',
        created_at: '2026-10-13T10:32:50+05:30',
        succeeded_at: null,
        submitted_at: null,
        reversed_at: null,
        failed_at: null,
        confirmed_at: null,
        retried_at: null,
        cancelled_at: null,
        acceptance_timestamp: null,
        source_ref_id: null,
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
        type: 'purchase',
        scheme: 'INF109K01761',
        allotted_units: null,
        purchased_amount: null,
        purchased_price: null,
        allotted_nav_date: null,
        mf_folio_input_detail: null,
      },
    },
  ],
  endpoints: [createMfPurchase, getMfPurchase, updateMfPurchase, listMfPurchases],
};
