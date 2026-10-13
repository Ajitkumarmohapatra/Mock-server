import { findObject, saveObject } from '../engine/store.ts';
import { istDate } from '../engine/time.ts';
import { v2Error, v2Failures } from './common.ts';
import type { AfterSuccessInput, Endpoint, Flow, Preset, Source } from './types.ts';

const FLOW = 'Payments';
const DOCS = 'https://fintechprimitives.com/docs/api/#payments';

function preset(id: string, label: string, source: Source[], body: unknown, note?: string): Preset {
  return { id, label, source, status: 200, body, note };
}

/** The stored payment with `overrides` applied. */
function payment(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { '...': '{{res}}', ...overrides };
}

const UPI_URI = 'upi://pay?pa=merchant@upi&pn=Merchant&mc=6211&tr=EZP{{res.id}}&tn=Pay&am={{res.amount}}.00&mam={{res.amount}}.00&cu=INR';

const success = {
  status: 'SUCCESS',
  debit_confirmed_at: '{{now}}',
  payment_reference: 'pay_{{hex32}}',
  failure_code: null,
  failed_reason: null,
  failed_at: null,
};

function failed(failureCode: string, failedReason: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return payment({ status: 'FAILED', failure_code: failureCode, failed_reason: failedReason, failed_at: '{{now}}', ...extra });
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48);
}

/**
 * Every failure_code / failed_reason pair seen in prod payment objects (webhooks and fp_payments).
 * Blank codes come from mandate auth payments; they still reach getPaymentById through the mandate flow.
 */
const FAILURE_PAIRS: Array<[string, string]> = [
  ['', ''],
  ['fp_payment_url_unused', 'Payment is failed by system due to inactivity'],
  ['insufficient_funds', 'Insufficient funds for payment. Please ensure your account has enough funds and retry'],
  ['inactive_mandate', 'Mandate is not active'],
  ['mandate_cancelled', 'Mandate Cancelled'],
  ['others', 'All debit retry windows exhausted for today'],
  ['', 'Collect expired'],
  ['', 'Acquirer risk validation failure'],
  ['', 'Mandate declined by remitter bank'],
  ['bank_downtime', 'Payment processing failed due to error at bank or wallet gateway. Please retry after sometime'],
  ['', 'Third party validation failure'],
  ['investor_bank_declined', 'Payment is declined by your bank. Please contact your bank or try again with another account'],
  ['payment failed due to error at payment gateway. please retry after sometime', 'Payment failed due to error at payment gateway. Please retry after sometime'],
  ['others', 'Mandate is already honoured'],
  ['', 'Issuer bank system unavailable'],
  ['fp_payment_expired', 'Payment is failed by system due to inactivity'],
  ['', 'Acquirer or beneficiary unavailable'],
  ['others', 'Mandate request limit has breached'],
  ['', 'PSP timeout'],
  ['pg_server_error', 'Payment failed due to error at payment gateway. Please retry after sometime'],
  ['', 'Transaction canceled or not completed by user'],
  ['others', 'Remitter CBS offline'],
  ['risk_check_failed', 'Payment declined due to risk or fraud checks. Please retry or use another account.'],
  ['late_authorised_refunded', 'Payment was authorised late by your bank. Any debited amount has been refunded.'],
  ['upi_app_unavailable', 'UPI app is not available. Please retry using different app'],
  ['others', 'Acquirer timeout'],
  ['pg_payment_expired', 'Payment was not completed within the allotted time. Please retry the payment'],
  ['', 'UPI payment response timeout'],
  ['', 'Invalid MPIN'],
  ['', 'Invalid bank response'],
  ['fp_order_ineligibility', 'The order set is not eligible for payment processing'],
  ['', 'Mandate cannot be created on this vpa'],
  ['', 'Response not received within TAT as set by payee'],
  ['', 'Allowable number of PIN tries exceeded'],
  ['others', 'Invalid transaction or member is not able to find appropriate response code for remitter'],
  ['others', 'Sequence number mismatch'],
  ['others', 'Suspected fraud - transaction decline based on risk score by remitter'],
  ['tpv_failed', 'Payment is made from different bank account to the one provided. Please retry using bank account provided'],
];

/** Codes that appear once in the list get a plain id; repeated codes are told apart by their reason. */
function failedId(code: string, reason: string): string {
  if (code === '') return reason === '' ? 'failed_blank' : `failed_blank_${slug(reason)}`;
  if (code.includes(' ')) return 'failed_freetext_pg_error';
  const repeats = FAILURE_PAIRS.filter(([other]) => other === code).length > 1;
  return repeats ? `failed_${code}_${slug(reason)}` : `failed_${code}`;
}

function failedLabel(code: string, reason: string): string {
  const shownCode = code === '' ? '""' : code;
  const shownReason = reason === '' ? '""' : reason;
  return `200 FAILED: ${shownCode} / ${shownReason}`;
}

function failedNote(code: string): string | undefined {
  if (code === '') return 'Blank failure_code (mandate auth payments). core-server must fall back to failed_reason or a generic message.';
  if (code.includes(' ')) return 'Prod oddity: failure_code is a lowercased free-text sentence.';
  return undefined;
}

const failedPresets: Preset[] = FAILURE_PAIRS.map(([code, reason]) =>
  preset(failedId(code, reason), failedLabel(code, reason), ['prod'], failed(code, reason), failedNote(code)),
);

const refund = {
  late_auth: true,
  refund_reference: 'rfnd_{{hex32}}',
  refund_reason: 'Payment was authorised late by your bank. Any debited amount has been refunded.',
  refund_created_at: '{{now}}',
};

const notFound = v2Error(
  'not_found',
  '404 Payment details are not present for the id provided',
  404,
  'Payment details are not present for the id provided',
  ['prod'],
);

const getPresets: Preset[] = [
  {
    id: 'stored',
    label: '200 Current state (PENDING until the checkout page or a webhook sets the outcome)',
    source: ['code'],
    status: 200,
    body: { '...': '{{res}}' },
    note: 'Default. Returns the payment as the mock holds it, so the hosted checkout page decides success or failure.',
  },
  preset('pending', '200 PENDING: checkout opened, money not yet debited', ['prod'], payment({ status: 'PENDING' })),
  preset(
    'pending_upi_uri',
    '200 PENDING with a upi://pay intent uri (token_url null)',
    ['prod'],
    payment({ status: 'PENDING', token_url: null, upi: { type: 'uri', vpa: null, uri: UPI_URI } }),
  ),
  preset('success', '200 SUCCESS: debit confirmed', ['prod'], payment(success)),
  ...failedPresets,
  preset(
    'failed_event_still_pending',
    '200 PENDING with blank failure_code (as carried by a payment.failed event)',
    ['prod'],
    payment({ status: 'PENDING', failure_code: '', failed_reason: '' }),
    'Prod oddity: payment.failed arrived with status PENDING 3 times. core-server should not mark the payment failed.',
  ),
  preset('created', '200 CREATED', ['code'], payment({ status: 'CREATED' }), 'In core-server FpPaymentStatus enum; never seen in prod.'),
  preset('initiated', '200 INITIATED (money left the bank, not yet with the AMC)', ['docs'], payment({ ...success, status: 'INITIATED', transfer_initiated_at: '{{now}}' })),
  preset(
    'approved',
    '200 APPROVED (settled to the AMC)',
    ['docs'],
    payment({ ...success, status: 'APPROVED', transfer_initiated_at: '{{now}}', settled_at: '{{now}}' }),
  ),
  preset(
    'submitted',
    '200 SUBMITTED',
    ['docs'],
    payment({ status: 'SUBMITTED', submitted_at: '{{now}}' }),
    'Not in core-server FpPaymentStatus enum: core-server keeps its local status.',
  ),
  preset(
    'rejected',
    '200 REJECTED',
    ['docs'],
    payment({ status: 'REJECTED', rejected_at: '{{now}}' }),
    'Not in core-server FpPaymentStatus enum: core-server keeps its local status.',
  ),
  preset('timedout', '200 TIMEDOUT', ['docs'], payment({ status: 'TIMEDOUT' }), 'Not in core-server FpPaymentStatus enum: core-server keeps its local status.'),
  preset(
    'late_auth_refunded',
    '200 SUCCESS but authorised late and refunded (refund_status SUCCESSFUL)',
    ['docs', 'code'],
    payment({ ...success, ...refund, refund_status: 'SUCCESSFUL' }),
    'core-server treats any payment with refund_created_at as FAILED for the investor.',
  ),
  preset(
    'late_auth_refunded_lowercase',
    '200 SUCCESS, late auth refunded (refund_status "successful" lowercase)',
    ['code'],
    payment({ ...success, ...refund, refund_status: 'successful' }),
    'core-server checks refund_status === "successful" literally.',
  ),
  preset(
    'late_auth_refund_pending',
    '200 SUCCESS, authorised late, refund still pending',
    ['unverified'],
    payment({ ...success, late_auth: true, refund_status: 'PENDING', refund_reason: refund.refund_reason }),
  ),
  preset(
    'lowercase_success',
    '200 status "success" in lowercase',
    ['unverified'],
    payment({ ...success, status: 'success' }),
    'Oddity: core-server only accepts the exact uppercase enum when persisting, so it keeps the local status (outcome mapping uppercases it though).',
  ),
  notFound,
  ...v2Failures,
];

/** FP returns only id and token_url; the stored payment needs the rest so later GETs, lists and webhooks are realistic. */
function recordPayment({ request, object }: AfterSuccessInput): void {
  if (!object) return;
  const orderIds = Array.isArray(request.amc_order_ids) ? request.amc_order_ids.map(Number) : [];
  const amounts = orderIds.map((id) => Number(findObject('mf_purchase', 'old_id', id)?.amount ?? 0));
  const total = amounts.reduce((sum, value) => sum + value, 0);
  saveObject('payment', {
    id: object.id,
    status: 'PENDING',
    payment_type: 'NETBANKING',
    provider_name: 'ONDC',
    method: typeof request.method === 'string' ? request.method : 'UPI',
    amc_order_ids: orderIds,
    from_bank_account_id: request.bank_account_id === undefined ? object.from_bank_account_id : Number(request.bank_account_id),
    debit_date: istDate(0),
    ...(total > 0 ? { amount: total } : {}),
  });
}

const createPresets: Preset[] = [
  preset(
    'checkout_url',
    '200 Payment created with a checkout token_url',
    ['prod'],
    { id: '{{res.id}}', token_url: '{{mock}}/mock-pages/checkout/{{res.id}}' },
    'core-server sends the investor to token_url.',
  ),
  preset(
    'upi_intent',
    '200 Payment created without token_url (UPI intent object instead)',
    ['prod'],
    { id: '{{res.id}}', token_url: null, upi: { type: 'uri', vpa: null, uri: null } },
    'Real prod response shape. The uri is only filled in on the later GET.',
  ),
  v2Error(
    'already_in_progress',
    '400 payment is already in progress given order set',
    400,
    'payment is already in progress given order set',
    ['prod'],
  ),
  v2Error(
    'order_not_eligible',
    '400 The order set is not eligible for payment processing',
    400,
    'The order set is not eligible for payment processing',
    ['prod', 'unverified'],
  ),
  v2Error('bank_account_not_found', '400 bank_account_id not found for the investor', 400, 'bank_account_id is invalid', ['docs', 'unverified']),
  ...v2Failures,
];

/** Every stored payment mapped with `overrides`, inside FP's Spring page envelope. */
function page(payments: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    last: true,
    total_pages: 1,
    total_elements: '{{list.length}}',
    size: 100,
    number: 0,
    first: true,
    number_of_elements: '{{list.length}}',
    payments,
    ...extra,
  };
}

function eachPayment(overrides: Record<string, unknown>): unknown {
  return { $each: '{{list}}', as: { '...': '{{item}}', ...overrides } };
}

const listPresets: Preset[] = [
  preset('from_store', '200 Payments the mock holds for these orders', ['prod'], page({ $each: '{{list}}', as: '{{item}}' })),
  preset('empty', '200 No payments for these orders', ['prod'], { ...page([]), total_elements: 0, number_of_elements: 0 }),
  preset(
    'all_success',
    '200 Every stored payment shown as SUCCESS',
    ['prod'],
    page(eachPayment({ status: 'SUCCESS', debit_confirmed_at: '{{now}}', payment_reference: 'pay_{{hex32}}' })),
  ),
  preset(
    'all_failed_insufficient_funds',
    '200 Every stored payment shown as FAILED (insufficient_funds)',
    ['prod'],
    page(
      eachPayment({
        status: 'FAILED',
        failure_code: 'insufficient_funds',
        failed_reason: 'Insufficient funds for payment. Please ensure your account has enough funds and retry',
        failed_at: '{{now}}',
      }),
    ),
  ),
  preset(
    'multiple_attempts',
    '200 Two attempts for the first order: FAILED then SUCCESS',
    ['prod', 'code'],
    {
      ...page([
        {
          '...': '{{list.0}}',
          id: 8999001,
          status: 'FAILED',
          failure_code: 'fp_payment_url_unused',
          failed_reason: 'Payment is failed by system due to inactivity',
          failed_at: '{{now}}',
          created_at: '2026-01-01T10:00:00+05:30',
        },
        { '...': '{{list.0}}', ...success },
      ]),
      total_elements: 2,
      number_of_elements: 2,
    },
    'Uses the first stored payment. core-server keeps the paid attempt, else the newest by created_at.',
  ),
  preset(
    'more_pages',
    '200 Page says last:false (more pages follow)',
    ['unverified'],
    page({ $each: '{{list}}', as: '{{item}}' }, { last: false, total_pages: 2 }),
    'core-server asks for the next page until last is not false or a page is empty (capped by PAYMENT_LOOKUP_MAX_PAGES).',
  ),
  ...v2Failures.map((failure) => ({ ...failure, note: 'core-server swallows any error here and renders from purchase state.' })),
];

const getReads = [
  'id',
  'payment_type',
  'status',
  'amount',
  'debit_date',
  'amc_order_ids[0]',
  'failed_reason',
  'method',
  'created_at',
  'submitted_at',
  'debit_confirmed_at',
  'failed_at',
  'transfer_initiated_at',
  'settled_at',
  'rejected_at',
  'from_bank_account_id',
  'provider_name',
  'failure_code',
  'late_auth',
  'refund_reference',
  'refund_reason',
  'refund_status',
  'refund_created_at',
  'token_url',
  'payment_reference',
];

const createPayment: Endpoint = {
  id: 'fp.payments.create_netbanking',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/api/pg/payments/netbanking',
  title: 'Create one-time payment (ONDC UPI checkout)',
  caller: 'PurchaseService.createPayment (purchase.service.ts:6186)',
  trigger: 'GET /v1/wealth/investment-order/:id/payment-url and the background link after consent (ensurePaymentLink)',
  reads: ['id', 'token_url'],
  docs: DOCS,
  resource: { type: 'payment', op: 'create' },
  defaultPreset: 'checkout_url',
  presets: createPresets,
  afterSuccess: recordPayment,
};

const getPayment: Endpoint = {
  id: 'fp.payments.get',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/api/pg/payments/:id',
  title: 'Fetch payment',
  caller: 'PurchaseService.getPaymentById (purchase.service.ts:6216)',
  trigger: 'POST /v1/wealth/payment/callback, GET /v1/wealth/investment-order/:id/payment-status, payment.* webhooks, reusable-payment check',
  reads: getReads,
  docs: DOCS,
  resource: { type: 'payment', op: 'get', idFrom: 'param' },
  defaultPreset: 'stored',
  presets: getPresets,
};

const listPayments: Endpoint = {
  id: 'fp.payments.list',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/api/pg/payments',
  title: 'List payments by AMC order ids',
  caller: 'PurchaseService.listPaymentsByAmcOrderIds (purchase.service.ts:6241)',
  trigger: 'GET /v1/wealth/transactions and /transactions/:id, purchase ledger sweep',
  reads: ['payments[]', 'last', ...getReads.map((field) => `payments[].${field}`)],
  docs: DOCS,
  resource: { type: 'payment', op: 'list', filters: { amc_order_ids: 'amc_order_ids' } },
  defaultPreset: 'from_store',
  presets: listPresets,
};

export const paymentsFlow: Flow = {
  name: FLOW,
  description: 'One-time UPI payment for a lumpsum order through FP payment gateway (ONDC): create checkout, fetch status, list by order.',
  resources: [
    {
      type: 'payment',
      sample: {
        id: 29788,
        payment_type: 'NETBANKING',
        status: 'PENDING',
        amount: 5000,
        debit_date: '2026-10-13',
        amc_order_ids: [29841],
        failed_reason: null,
        method: 'UPI',
        created_at: '2026-10-13T10:33:00+05:30',
        submitted_at: null,
        debit_confirmed_at: null,
        failed_at: null,
        transfer_initiated_at: null,
        settled_at: null,
        rejected_at: null,
        from_bank_account_id: 7580,
        provider_name: 'ONDC',
        failure_code: null,
        late_auth: false,
        refund_reference: null,
        refund_reason: null,
        refund_status: null,
        refund_created_at: null,
        upi: { type: null, vpa: null, uri: null },
        digital_rupee: { type: null, uri: null },
        token_url: null,
        payment_reference: null,
        mandate_id: null,
      },
    },
  ],
  endpoints: [createPayment, getPayment, listPayments],
};
