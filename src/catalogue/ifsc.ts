import type { Endpoint, Flow, Preset, Source } from './types.ts';

function preset(id: string, label: string, source: Source[], body: unknown, note?: string, status = 200): Preset {
  return { id, label, source, status, body, note };
}

/** Public Razorpay IFSC record (HDFC0000001 as served by ifsc.razorpay.com), with IFSC echoed from the path. */
function branch(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    CENTRE: 'MUMBAI',
    RTGS: true,
    BRANCH: 'TULSIANI CHMBRS - NARIMAN PT',
    ADDRESS: '101-104 TULSIANI CHAMBERSFREE PRESS JOURNAL MARGNARIMAN POINTMUMBAI MAHARASHTRA 400 021',
    DISTRICT: 'MUMBAI',
    MICR: '400240003',
    CITY: 'GREATER MUMBAI',
    UPI: true,
    ISO3166: 'IN-MH',
    SWIFT: 'HDFCINBB',
    IMPS: true,
    STATE: 'MAHARASHTRA',
    CONTACT: '+912200000000',
    NEFT: true,
    BANK: 'HDFC Bank',
    BANKCODE: 'HDFC',
    IFSC: '{{params.ifsc}}',
    ...overrides,
  };
}

const NOT_FOUND_NOTE = 'core-server answers 404 "Unable to find IFSC details"; after an RPD success the bank account is created with an empty bank name.';

const presets: Preset[] = [
  preset('found', '200 Branch found (all payment modes)', ['docs'], branch(), 'Shape copied from the public API. BANK and BRANCH stay HDFC whatever IFSC is asked for.'),
  preset(
    'found_no_swift_micr',
    '200 Branch found without SWIFT or MICR',
    ['unverified'],
    branch({ SWIFT: null, MICR: null, CONTACT: '' }),
    'Common for smaller branches. core-server stores micrCode null.',
  ),
  preset(
    'found_cooperative_no_upi_rtgs',
    '200 Branch found: cooperative bank, NEFT/IMPS only (UPI and RTGS false)',
    ['unverified'],
    branch({
      BANK: 'Test Co-operative Bank',
      BANKCODE: 'TCBX',
      BRANCH: 'TEST NAGAR',
      ADDRESS: '1 TEST NAGAR, PUNE 411001',
      CENTRE: 'PUNE',
      CITY: 'PUNE',
      DISTRICT: 'PUNE',
      ISO3166: 'IN-MH',
      SWIFT: null,
      MICR: null,
      CONTACT: '',
      UPI: false,
      RTGS: false,
      IMPS: true,
      NEFT: true,
    }),
    'core-server ignores the mode flags.',
  ),
  preset('found_neft_only', '200 Branch found: NEFT only (UPI, IMPS, RTGS false)', ['unverified'], branch({ UPI: false, IMPS: false, RTGS: false, SWIFT: null })),
  preset(
    'found_without_ifsc',
    '200 Body without IFSC (empty object)',
    ['code'],
    {},
    `LookupService treats a body without IFSC as not found. ${NOT_FOUND_NOTE}`,
  ),
  {
    id: 'not_found',
    label: '404 Not Found (unknown IFSC)',
    source: ['docs'],
    status: 404,
    headers: { 'content-type': 'text/plain' },
    note: `Razorpay sends the text "Not Found"; the mock sends no body. ${NOT_FOUND_NOTE}`,
  },
  preset('server_error', '500 Internal Server Error', ['unverified'], { error: 'Internal Server Error' }, `core-server maps any failure to 404. ${NOT_FOUND_NOTE}`, 500),
  {
    id: 'bad_gateway',
    label: '502 Bad Gateway (no body)',
    source: ['unverified'],
    status: 502,
    headers: { 'content-type': 'text/html' },
    note: NOT_FOUND_NOTE,
  },
];

const ifscLookup: Endpoint = {
  id: 'razorpay.ifsc',
  flow: 'IFSC lookup (Razorpay)',
  partner: 'Razorpay',
  method: 'GET',
  host: 'ifsc.razorpay.com',
  path: '/:ifsc',
  title: 'Bank and branch for an IFSC',
  caller: 'LookupService.getBankDetailsFromIfsc (lookup.service.ts:68)',
  trigger:
    'GET /v1/lookup/ifsc, GET /v1/users/ifsc/details, bank account update with a new IFSC (UsersService.updateBankAccount), DECENTRO_RPD_SUCCEEDED (UsersService.handleRpdSucceeded)',
  reads: ['IFSC (presence only)', 'BANK', 'BRANCH', 'MICR'],
  docs: 'https://github.com/razorpay/ifsc/wiki/API',
  defaultPreset: 'found',
  presets,
};

export const ifscFlow: Flow = {
  name: 'IFSC lookup (Razorpay)',
  description: 'Public Razorpay IFSC API (no auth), reached through HTTPS_PROXY. Names the bank and branch of a bank account.',
  resources: [],
  endpoints: [ifscLookup],
};
