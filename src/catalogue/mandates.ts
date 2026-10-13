import { saveObject, newStringId } from '../engine/store.ts';
import { istDate } from '../engine/time.ts';
import { gatewayNotFound, rateLimited, v2Error, v2Failures } from './common.ts';
import type { Endpoint, Flow, Preset, Source } from './types.ts';

function preset(id: string, label: string, source: Source[], body: unknown, note?: string): Preset {
  return { id, label, source, status: 200, body, note };
}

/** Fake UMRNs (prod values are masked); stable per mandate so repeated GETs agree. */
const UPI_UMRN = 'mockumrn{{res.id}}00000000000000000000000000';
const NACH_UMRN = 'MOCK00000000{{res.id}}';

/** The stored mandate with every lifecycle field reset, then `overrides` applied. */
function mandate(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    '...': '{{res}}',
    umrn: null,
    received_at: null,
    submitted_at: null,
    approved_at: null,
    rejected_at: null,
    cancelled_at: null,
    rejected_reason: null,
    ...overrides,
  };
}

function rejected(reason: string | null, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return mandate({ mandate_status: 'REJECTED', umrn: UPI_UMRN, rejected_at: '{{now}}', rejected_reason: reason, ...overrides });
}

const REJECTION_REASONS: Array<[string, string, number]> = [
  ['collect_expired', 'Collect expired', 99],
  ['acquirer_risk_validation_failure', 'Acquirer risk validation failure', 80],
  ['declined_by_remitter_bank', 'Mandate declined by remitter bank', 62],
  ['third_party_validation_failure', 'Third party validation failure', 41],
  ['payment_gateway_error', 'Payment failed due to error at payment gateway. Please retry after sometime', 16],
  ['psp_timeout', 'PSP timeout', 15],
  ['acquirer_or_beneficiary_unavailable', 'Acquirer or beneficiary unavailable', 14],
  ['issuer_bank_unavailable', 'Issuer bank system unavailable', 13],
  ['cancelled_by_user', 'Transaction canceled or not completed by user', 12],
  ['invalid_mpin', 'Invalid MPIN', 4],
  ['invalid_bank_response', 'Invalid bank response', 4],
  ['upi_response_timeout', 'UPI payment response timeout', 4],
  ['vpa_not_supported', 'Mandate cannot be created on this vpa', 1],
  ['response_not_within_tat', 'Response not received within TAT as set by payee', 1],
  ['pin_tries_exceeded', 'Allowable number of PIN tries exceeded', 1],
];

const rejectedPresets: Preset[] = REJECTION_REASONS.map(([slug, reason, count]) =>
  slug === 'collect_expired'
    ? preset(
        `rejected_${slug}`,
        `200 REJECTED: ${reason}`,
        ['prod'],
        rejected(reason, { umrn: '', approved_at: '{{now}}' }),
        `${count} prod webhooks. Prod quirk kept: approved_at is set and umrn is "" on this rejection.`,
      )
    : preset(`rejected_${slug}`, `200 REJECTED: ${reason}`, ['prod'], rejected(reason), `${count} prod mandates/webhooks with this reason.`),
);

const fetchRateLimited: Preset = {
  ...rateLimited,
  label: '429 API rate limit exceeded (7,905 hits in 7 days, mostly the 2 AM reconciliation sweep)',
  note: 'refreshLatestMandateFromFp logs and keeps the stored status; the webhook and postback paths rethrow.',
};

const fetchPresets: Preset[] = [
  {
    id: 'stored',
    label: '200 Current state (CREATED until the mandate page or a webhook sets the outcome)',
    source: ['code'],
    status: 200,
    body: { '...': '{{res}}' },
    note: 'Default. Returns the mandate as the mock holds it, so the hosted mandate page decides approval or rejection.',
  },
  preset(
    'approved',
    '200 APPROVED: mandate authorised, SIP can be confirmed',
    ['prod'],
    mandate({ mandate_status: 'APPROVED', umrn: UPI_UMRN, approved_at: '{{now}}' }),
    'Emits WEALTH_MANDATE_APPROVED and syncs the investment order.',
  ),
  preset('created', '200 CREATED: investor has not authorised yet', ['prod'], mandate({ mandate_status: 'CREATED' })),
  preset(
    'created_e_mandate',
    '200 CREATED: eNACH (E_MANDATE) mandate awaiting authorisation',
    ['prod'],
    mandate({ mandate_status: 'CREATED', mandate_type: 'E_MANDATE' }),
    'Only 2 E_MANDATE mandates in prod (core-server uses eNACH when the limit is above 1 lakh).',
  ),
  preset(
    'approved_e_mandate',
    '200 APPROVED: eNACH (E_MANDATE) mandate',
    ['docs'],
    mandate({ mandate_status: 'APPROVED', mandate_type: 'E_MANDATE', umrn: NACH_UMRN, approved_at: '{{now}}' }),
  ),
  preset(
    'submitted',
    '200 SUBMITTED: investor authorised, bank approval pending',
    ['docs'],
    mandate({ mandate_status: 'SUBMITTED', submitted_at: '{{now}}' }),
    'Never seen in prod. Stored as SUBMITTED; no status event is emitted.',
  ),
  preset(
    'received',
    '200 RECEIVED: BSE-only status, not in core-server mandate_status enum',
    ['docs'],
    mandate({ mandate_status: 'RECEIVED', received_at: '{{now}}' }),
    'Postgres rejects the write (invalid enum value): webhook processing fails; reconciliation logs the error but returns the in-memory RECEIVED status.',
  ),
  preset(
    'cancelled',
    '200 CANCELLED: Mandate Cancelled',
    ['prod'],
    mandate({ mandate_status: 'CANCELLED', umrn: UPI_UMRN, approved_at: '{{now}}', cancelled_at: '{{now}}', rejected_reason: 'Mandate Cancelled' }),
    '1,348 prod webhooks. core-server stamps cancelled_at and emits WEALTH_MANDATE_CANCELLED.',
  ),
  ...rejectedPresets,
  preset(
    'rejected_no_reason',
    '200 REJECTED with rejected_reason null',
    ['unverified'],
    rejected(null),
    'core-server keeps any previous failureReason and emits WEALTH_MANDATE_REJECTED with reason null.',
  ),
  v2Error('not_found', '404 Mandate not found (message unverified)', 404, 'No mandate found with given input', ['unverified'], { code: 'RESOURCE_NOT_FOUND' }),
  gatewayNotFound,
  fetchRateLimited,
  ...v2Failures.filter((item) => item !== rateLimited),
];

const CREATE_FAILURE_NOTE =
  'core-server saved a CREATED fp_mandates row before calling FP; on retry it reuses that row and sends mandate_id 0 (Number(null)) to emandate/auth.';

const createPresets: Preset[] = ([
  {
    id: 'created',
    label: '200 Mandate created: id + mandate_ref',
    source: ['prod', 'docs'],
    status: 200,
    body: { id: '{{res.id}}', mandate_ref: 'man_{{hex32}}' },
    note: 'core-server stores Number(id) as externalId and mandate_ref, then calls emandate/auth.',
  },
  {
    id: 'created_id_only',
    label: '200 Mandate created: id only (generic FP docs shape)',
    source: ['docs'],
    status: 200,
    body: { id: '{{res.id}}' },
    note: 'mandate_ref is undefined, so fp_mandates.mandate_ref stays null until a webhook or fetch fills it.',
  },
  {
    id: 'created_full_object',
    label: '200 Mandate created: full mandate object',
    source: ['unverified'],
    status: 200,
    body: { '...': '{{res}}', mandate_ref: 'man_{{hex32}}', mandate_status: 'CREATED' },
  },
  v2Error('invalid_bank_account', '400 Invalid bank_account_id (message unverified)', 400, 'Invalid bank account id', ['unverified']),
  v2Error('invalid_mandate_limit', '400 Invalid mandate_limit (message unverified)', 400, 'mandate_limit must be greater than 0', ['unverified']),
  v2Error('invalid_mandate_type', '400 Unsupported mandate_type (message unverified)', 400, 'Invalid mandate type', ['unverified']),
  ...v2Failures,
] as Preset[]).map((item) => (item.status >= 400 ? { ...item, note: item.note ?? CREATE_FAILURE_NOTE } : item));

const authResponse = (tokenUrl: unknown, upi?: unknown) => (upi === undefined ? { id: '{{res.id}}', token_url: tokenUrl } : { id: '{{res.id}}', token_url: tokenUrl, upi });

const UPI_URI = 'upi://mandate?pa=cybrillapoa@icici&pn=Cybrilla&mc=6211&tr=MOCK{{res.id}}&am=1.00&cu=INR&mn=Autopay&rev=Y&recur=ASPRESENTED&validitystart={{today}}&purpose=14';

const authPresets: Preset[] = [
  {
    id: 'token_url',
    label: '200 Authorisation link (token_url) to the hosted mandate page',
    source: ['docs', 'code'],
    status: 200,
    body: authResponse('{{mock}}/mock-pages/mandate/{{res.id}}'),
    note: 'core-server returns token_url to the app as the mandate URL and emits WEALTH_MANDATE_SUBMITTED.',
  },
  {
    id: 'upi_intent',
    label: '200 UPI intent: token_url "" with a upi://mandate URI',
    source: ['docs'],
    status: 200,
    body: authResponse('', { type: 'uri', vpa: null, uri: UPI_URI }),
    note: 'core-server only reads token_url, so the app gets url null and the UPI URI is lost.',
  },
  {
    id: 'upi_intent_null_token',
    label: '200 UPI intent: token_url null with a upi://mandate URI',
    source: ['unverified'],
    status: 200,
    body: authResponse(null, { type: 'uri', vpa: null, uri: UPI_URI }),
    note: 'Same shape FP returns for POST /api/pg/payments/netbanking in prod. App gets url null.',
  },
  {
    id: 'token_url_null',
    label: '200 No link: token_url null, upi fields null',
    source: ['code', 'unverified'],
    status: 200,
    body: authResponse(null, { type: null, vpa: null, uri: null }),
    note: 'core-server maps it to url null; the app has nothing to open.',
  },
  v2Error(
    'mandate_not_created',
    '400 Mandate is not in CREATED state (message unverified)',
    400,
    'Mandate is not in CREATED state',
    ['unverified'],
  ),
  v2Error('invalid_mandate_id', '400 Invalid mandate id (message unverified)', 400, 'Invalid mandate id', ['unverified']),
  ...v2Failures,
];

const createMandate: Endpoint = {
  id: 'pg.mandates.create',
  flow: 'Mandates',
  partner: 'FP',
  method: 'POST',
  path: '/api/pg/mandates',
  title: 'Create UPI Autopay / eNACH mandate',
  caller: 'MandateService.createNewMandate (fintech-primitives/services/mandate.service.ts:74)',
  trigger:
    'GET /v1/wealth/investment-order/:id/mandate/url when no CREATED/SUBMITTED mandate exists (or the last one was REJECTED/CANCELLED). E_MANDATE if limit > 1 lakh, else UPI.',
  reads: ['id (stored via Number())', 'mandate_ref'],
  docs: 'https://fintechprimitives.com/docs/api/#create-a-mandate-enach-amp-upi-autopay',
  resource: { type: 'mandate', op: 'create' },
  defaultPreset: 'created',
  presets: createPresets,
  afterSuccess: ({ object, response }) => {
    if (!object) return;
    const returned = response && typeof response === 'object' ? (response as Record<string, unknown>).mandate_ref : undefined;
    const ref = typeof returned === 'string' && returned ? returned : newStringId('man_');
    const today = istDate(0);
    const validTo = new Date(`${Number(today.slice(0, 4)) + 30}${today.slice(4)}T00:00:00Z`);
    validTo.setUTCDate(validTo.getUTCDate() - 1);
    saveObject('mandate', { id: object.id, mandate_ref: ref, mandate_token: ref, valid_from: today, valid_to: validTo.toISOString().slice(0, 10) });
  },
};

const authoriseMandate: Endpoint = {
  id: 'pg.mandates.authorise',
  flow: 'Mandates',
  partner: 'FP',
  method: 'POST',
  path: '/api/pg/payments/emandate/auth',
  title: 'Authorise mandate (get the redirect link)',
  caller: 'MandateService.authoriseMandate (fintech-primitives/services/mandate.service.ts:259)',
  trigger: 'Right after create (or reuse) in GET /v1/wealth/investment-order/:id/mandate/url; payment_postback_url = /v1/wealth/mandate/payment/callback',
  reads: ['token_url'],
  docs: 'https://fintechprimitives.com/docs/api/#authorize-a-mandate-enach-and-upi-autopay',
  resource: { type: 'mandate_auth', op: 'create' },
  defaultPreset: 'token_url',
  presets: authPresets,
};

const fetchMandate: Endpoint = {
  id: 'pg.mandates.get',
  flow: 'Mandates',
  partner: 'FP',
  method: 'GET',
  path: '/api/pg/mandates/:id',
  title: 'Fetch mandate status',
  caller: 'MandateService.fetchMandateById (fintech-primitives/services/mandate.service.ts:298)',
  trigger:
    'mandate.* webhook (handleMandateWebhook :313), POST /v1/wealth/mandate/payment/callback (handlePaymentWebhook :373), 2 AM reconciliation cron (refreshLatestMandateFromFp :675)',
  reads: ['mandate_status (cast to Postgres enum CREATED|APPROVED|REJECTED|CANCELLED|SUBMITTED)', 'mandate_ref', 'rejected_reason'],
  docs: 'https://fintechprimitives.com/docs/api/#fetch-a-mandate',
  resource: { type: 'mandate', op: 'get', idFrom: 'param' },
  defaultPreset: 'stored',
  presets: fetchPresets,
};

export const mandatesFlow: Flow = {
  name: 'Mandates',
  description: 'UPI Autopay / eNACH mandates on the FP payment gateway (CYBRILLAPOA): create, authorise, fetch status.',
  resources: [
    {
      type: 'mandate',
      sample: {
        id: 4286,
        umrn: null,
        valid_to: '2056-10-12',
        created_at: '2026-10-13T11:09:51+05:30',
        valid_from: '2026-10-13',
        approved_at: null,
        mandate_ref: 'man_a5843290976a9b5886814226526317ff',
        provider_id: 2,
        received_at: null,
        rejected_at: null,
        cancelled_at: null,
        mandate_type: 'UPI',
        submitted_at: null,
        mandate_limit: 20,
        mandate_token: 'man_a5843290976a9b5886814226526317ff',
        provider_name: 'CYBRILLAPOA',
        mandate_status: 'CREATED',
        bank_account_id: 5338,
        rejected_reason: null,
      },
    },
    {
      type: 'mandate_auth',
      sample: {
        id: 4476,
        upi: { uri: null, vpa: null, type: null },
        amount: 1,
        method: 'UPI',
        status: 'PENDING',
        failed_at: null,
        late_auth: false,
        token_url: null,
        created_at: '2026-10-13T11:21:40+05:30',
        debit_date: '2026-10-13',
        mandate_id: 1269,
        settled_at: null,
        rejected_at: null,
        failure_code: '',
        payment_type: 'AUTH_TRANSACTION',
        submitted_at: null,
        amc_order_ids: null,
        digital_rupee: { uri: null, type: null },
        failed_reason: '',
        provider_name: 'CYBRILLAPOA',
        refund_reason: null,
        refund_status: null,
        refund_reference: null,
        payment_reference: null,
        refund_created_at: null,
        debit_confirmed_at: null,
        from_bank_account_id: null,
        transfer_initiated_at: null,
      },
    },
  ],
  endpoints: [createMandate, authoriseMandate, fetchMandate],
};
