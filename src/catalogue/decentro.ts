import { saveObject } from '../engine/store.ts';
import type { AfterSuccessInput, Endpoint, Flow, Preset, Source } from './types.ts';

const FLOW = 'Decentro';
const KYC_HOST = 'in.decentro.tech';
const PAYMENTS_HOST = 'api.decentro.tech';
const TIMESTAMP = '{{today}} 13:08:17.864015 IST (GMT +0530)';

function preset(id: string, label: string, source: Source[], body: unknown, note?: string, status = 200): Preset {
  return { id, label, source, status, body, note };
}

/**
 * Decentro's gateway answers 504 with an nginx HTML page. The mock sends an empty body instead,
 * so axios sees `''` where prod sees the HTML string.
 */
function gatewayTimeout(note: string): Preset {
  return {
    id: 'gateway_timeout',
    label: '504 Gateway Time-out (nginx HTML page)',
    source: ['prod'],
    status: 504,
    headers: { 'content-type': 'text/html' },
    note: `Real body: <html>…<h1>504 Gateway Time-out</h1>…</html>. Mock sends no body. ${note}`,
  };
}

const unauthorizedClientId = preset(
  'unauthorized_client_id',
  '401 Unauthorized (bad client_id, gateway body)',
  ['docs'],
  { message: 'Unauthorized', request_id: '{{request_id}}' },
  undefined,
  401,
);

const invalidClientSecret = preset(
  'invalid_client_secret',
  '401 Invalid client_secret (E00008)',
  ['docs', 'unverified'],
  { decentro_txn_id: '{{hex32}}', status: 'FAILURE', response_code: 'E00008', message: 'Invalid authentication credentials' },
  'Docs shape (snake_case even on camelCase APIs); message text unverified.',
  401,
);

// ---------------------------------------------------------------- PAN details (public registry validate)

const ADDRESS_EMPTY = { line1: '', line2: '', streetName: '', pincode: '', city: '', state: '', country: 'India', full: '' };
const ADDRESS_FULL = {
  line1: '1 Test Street',
  line2: 'Test Area',
  streetName: 'Test Road',
  pincode: '560001',
  city: 'BENGALURU',
  state: 'KARNATAKA',
  country: 'India',
  full: '1 Test Street, Test Area, Test Road, BENGALURU, KARNATAKA, 560001',
};

const KYC_RESULT = {
  idNumber: '{{req.id_number}}',
  idStatus: 'VALID',
  panStatus: 'VALID',
  category: 'INDIVIDUAL OR PERSON',
  panType: 'Person',
  fullName: 'Test User',
  displayName: 'Test User',
  firstName: 'Test',
  middleName: '',
  lastName: 'User',
  fatherName: 'Test Father',
  gender: 'M',
  dateOfBirth: '01-01-1990',
  maskedAadhaar: '********1234',
  aadhaarSeedingStatus: 'Successful',
  mobile: '',
  email: '',
  address: ADDRESS_FULL,
};

function panEnvelope(rest: Record<string, unknown>): Record<string, unknown> {
  return { ...rest, requestTimestamp: TIMESTAMP, responseTimestamp: TIMESTAMP, decentroTxnId: '{{hex32}}' };
}

/** A success_pan response; `result` overrides kycResult keys (undefined drops a key). */
function panSuccess(result: Record<string, unknown> = {}): Record<string, unknown> {
  const kycResult = Object.fromEntries(Object.entries({ ...KYC_RESULT, ...result }).filter(([, value]) => value !== undefined));
  return panEnvelope({
    kycStatus: 'SUCCESS',
    status: 'SUCCESS',
    message: 'KYC Details for PAN retrieved successfully',
    kycResult,
    responseKey: 'success_pan',
    responseCode: 'S00000',
  });
}

/** PAN errors carry message/responseCode inside `error`, not at the top level. */
function panError(id: string, label: string, status: number, kycStatus: string, responseKey: string, responseCode: string, message: string, source: Source[], note?: string): Preset {
  return preset(
    id,
    label,
    source,
    panEnvelope({ kycStatus, status: status === 200 ? 'SUCCESS' : 'FAILURE', error: { message, responseCode }, responseKey }),
    note,
    status,
  );
}

const PAN_NOTE_DOCS_TEXT = 'Key and code from docs; message text paraphrased.';

const panPresets: Preset[] = [
  preset('success_full', '200 PAN details: valid PAN, full name, DOB and address', ['prod'], panSuccess()),
  preset(
    'success_address_country_only',
    '200 PAN details: address empty except country (most common in prod)',
    ['prod'],
    panSuccess({ address: ADDRESS_EMPTY }),
    'Seen in 804 of 1040 prod success rows.',
  ),
  preset(
    'success_single_name',
    '200 PAN details: single-name PAN (firstName empty, fullName = lastName)',
    ['prod'],
    panSuccess({ fullName: 'User', displayName: 'User', firstName: '', lastName: 'User', fatherName: '' }),
    'firstName empty in 172 of 1040 prod rows.',
  ),
  preset('success_middle_name', '200 PAN details: with middle name', ['prod'], panSuccess({ fullName: 'Test Middle User', displayName: 'Test Middle User', middleName: 'Middle' })),
  preset(
    'success_aadhaar_unseeded',
    '200 PAN details: Aadhaar not seeded (UnSuccessful)',
    ['prod'],
    panSuccess({ aadhaarSeedingStatus: 'UnSuccessful', maskedAadhaar: '12********34' }),
  ),
  preset('success_masked_aadhaar_alt', '200 PAN details: masked Aadhaar in 12********34 format', ['prod'], panSuccess({ maskedAadhaar: '12********34' })),
  preset('success_masked_aadhaar_empty', '200 PAN details: masked Aadhaar empty', ['prod'], panSuccess({ maskedAadhaar: '' })),
  preset('success_contact_present', '200 PAN details: masked mobile and email present', ['prod'], panSuccess({ mobile: '99XXXXXX99', email: 'us**@example.com' })),
  preset('success_gender_t', '200 PAN details: gender T', ['prod'], panSuccess({ gender: 'T' })),
  preset('success_gender_empty', '200 PAN details: gender empty', ['prod'], panSuccess({ gender: '' })),
  preset(
    'success_no_dob',
    '200 PAN details: DOB empty (core-server stores no DOB)',
    ['prod'],
    panSuccess({ dateOfBirth: '', gender: '', address: undefined }),
    'Prod: 8 rows with empty DOB and gender and no address. The DOB repair flow cannot use this result.',
  ),
  preset('success_no_address', '200 PAN details: address key absent', ['prod'], panSuccess({ address: undefined })),
  preset(
    'success_basic_tier_name_only',
    '200 PAN details: basic PAN tier (name only, no DOB)',
    ['docs'],
    panEnvelope({
      kycStatus: 'SUCCESS',
      status: 'SUCCESS',
      message: 'KYC Details for PAN retrieved successfully',
      kycResult: { idNumber: '{{req.id_number}}', idStatus: 'VALID', category: 'INDIVIDUAL OR PERSON', name: 'Test User' },
      responseKey: 'success_pan',
      responseCode: 'S00000',
    }),
    'What document_type PAN returns. core-server falls back from fullName to name.',
  ),
  panError(
    'no_record',
    '200 No records found for the PAN (kycStatus FAILURE)',
    200,
    'FAILURE',
    'error_invalid_pan',
    'E00021',
    'No records found for the given ID.',
    ['prod', 'docs'],
    'HTTP 200 with status SUCCESS but kycStatus FAILURE. core-server stores it with isValid false (and caches it for the PAN).',
  ),
  panError(
    'invalid_pan_format',
    '400 Invalid PAN format',
    400,
    'FAILURE',
    'error_invalid_pan',
    'E00021',
    'Invalid PAN. PAN should be 10 characters long: 5 letters, 4 digits, 1 letter.',
    ['prod', 'docs'],
    PAN_NOTE_DOCS_TEXT,
  ),
  preset(
    'empty_reference_id',
    '400 error_empty_reference_id',
    ['docs'],
    panEnvelope({ status: 'FAILURE', message: 'Reference ID cannot be empty.', responseKey: 'error_empty_reference_id', responseCode: 'E00009' }),
    `Top-level message/responseCode and no kycStatus, per docs. ${PAN_NOTE_DOCS_TEXT}`,
    400,
  ),
  panError('consent_false', '400 error_consent_false', 400, 'UNKNOWN', 'error_consent_false', 'E00009', 'Consent is required to proceed.', ['docs'], PAN_NOTE_DOCS_TEXT),
  panError('empty_purpose', '400 error_empty_purpose', 400, 'UNKNOWN', 'error_empty_purpose', 'E00009', 'Consent purpose cannot be empty.', ['docs'], PAN_NOTE_DOCS_TEXT),
  panError(
    'short_purpose_length',
    '400 error_short_purpose_length (consent_purpose under 20 characters)',
    400,
    'UNKNOWN',
    'error_short_purpose_length',
    'E00009',
    'Consent purpose should be at least 20 characters long.',
    ['docs'],
    PAN_NOTE_DOCS_TEXT,
  ),
  unauthorizedClientId,
  invalidClientSecret,
  panError(
    'provider_error',
    '500 error_provider_error E00045 (registry down)',
    500,
    'UNKNOWN',
    'error_provider_error',
    'E00045',
    'Unexpected response received from the underlying data source / repository. It may be having a downtime. Please try again in some time.',
    ['docs'],
    PAN_NOTE_DOCS_TEXT,
  ),
  gatewayTimeout('Prod saved a decentro_pan_details row with every field empty; with no body core-server returns null and saves nothing.'),
];

const panValidate: Endpoint = {
  id: 'decentro.pan_validate',
  flow: FLOW,
  partner: 'Decentro',
  method: 'POST',
  host: KYC_HOST,
  path: '/kyc/public_registry/validate',
  title: 'PAN details (PAN_DETAILED_COMPLETE): name, DOB, gender, address behind a PAN',
  caller: 'DecentroService.fetchPanDetails (decentro.service.ts:185)',
  trigger: 'POST /v1/users/pan/details, POST /v1/users/pan/verify identity repair, USER_CREATED background verify. Cached per PAN in decentro_pan_details',
  reads: [
    'kycStatus, status, message, responseKey, responseCode, decentroTxnId, requestTimestamp, responseTimestamp',
    'kycResult.idNumber, idStatus, panStatus, panType, category',
    'kycResult.firstName, middleName, lastName, fullName ?? name, fatherName, gender',
    'kycResult.dateOfBirth (DD-MM-YYYY), mobile, email, aadhaarSeedingStatus, maskedAadhaar, address{}',
  ],
  docs: 'https://docs.decentro.tech/reference/kyc-and-onboarding-api-reference-identities-verification-services-customer-verification-validate-api',
  defaultPreset: 'success_full',
  presets: panPresets,
};

// ---------------------------------------------------------------- Customer data pull (mobile -> PAN prefill)

const PERSONAL_INFO = { fullName: 'TEST USER', dob: '1990-01-01', gender: 'Male', totalIncome: '3,00,001 - 5,00,000', occupation: 'SALARIED', age: '36' };

const IDENTITY_EMPTY = { panNumber: [], passportNumber: [], drivingLicense: [], voterId: [], aadhaarNumber: [], rationCard: [], otherId: [] };

function address(sequence: string, type: string, reportedDate: string, line = '1 TEST STREET TEST AREA BENGALURU', state = 'KARNATAKA', postal = '560001') {
  return { sequence, address: line, state, type, postal, reportedDate };
}

const PULL_DATA = {
  reportOrderNumber: '',
  personalInfo: PERSONAL_INFO,
  phoneInfo: [
    { sequence: '1', reportedDate: '2026-08-31', typeCode: 'H', number: '9999999999' },
    { sequence: '2', reportedDate: '2025-12-31', typeCode: 'M', number: '919999999999' },
  ],
  emailInfo: [{ sequence: '1', reportedDate: '2026-08-31', emailAddress: 'user@example.com' }],
  identityInfo: {
    ...IDENTITY_EMPTY,
    panNumber: [{ sequence: '1', idNumber: 'ABCPE1234F' }],
    aadhaarNumber: [{ sequence: '1', idNumber: 'XXXXXXXX1234' }],
  },
  addressInfo: [address('1', 'Primary', '2026-08-31'), address('2', '', '2024-03-31', '2 TEST LANE TEST NAGAR PUNE', 'MAHARASHTRA', '411001')],
};

/** A data-pull success; `data` overrides keys of the sample data (shallow). */
function pullSuccess(data: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    decentroTxnId: '{{hex32}}',
    status: 'SUCCESS',
    responseCode: 'S00000',
    message: 'Data pulled successfully',
    data: { ...PULL_DATA, ...data },
    responseKey: 'success_customer_data_pull',
  };
}

function pullError(id: string, label: string, status: number, responseKey: string, responseCode: string, message: string, source: Source[], note?: string, providerMessage = false): Preset {
  return preset(
    id,
    label,
    source,
    { status: 'FAILURE', message, responseKey, responseCode, decentroTxnId: '{{hex32}}', ...(providerMessage ? { providerMessage: message } : {}) },
    note,
    status,
  );
}

const PULL_ERROR_NOTE = 'core-server saves and caches this for the mobile, so no PAN prefill for it later.';
const DOWNTIME = 'Unexpected response received from the underlying data source / repository. It may be having a downtime. Please try again in some time and check our email / status alerts.';
const DOCS_TEXT = 'Key and code from docs; message text paraphrased.';

const DOCS_400S: Array<[string, string, string]> = [
  ['error_purpose_missing', 'E00009', 'Consent purpose is missing.'],
  ['error_invalid_consent', 'E00009', 'Invalid value for consent.'],
  ['error_short_purpose_length', 'E00009', 'Consent purpose should be at least 20 characters long.'],
  ['error_long_purpose_length', 'E00009', 'Consent purpose is too long.'],
  ['error_invalid_mobile', 'E00009', 'Invalid mobile number.'],
  ['error_empty_name', 'E00009', 'Name cannot be empty.'],
  ['error_malformed_request', 'E00009', 'Malformed request.'],
  ['error_invalid_document_type_or_id_value', 'E00009', 'Invalid document type or ID value.'],
  ['error_empty_mobile', 'E00036', 'Mobile number cannot be empty.'],
  ['error_duplicate_reference_id', 'E00009', 'Duplicate reference ID.'],
];

const pullPresets: Preset[] = [
  preset('success_with_pan', '200 Data pulled: one PAN, Primary address, email', ['prod'], pullSuccess()),
  preset(
    'success_multiple_pans',
    '200 Data pulled: two PANs on the bureau file (core-server takes the first)',
    ['prod'],
    pullSuccess({
      reportOrderNumber: '1234567890',
      identityInfo: {
        ...PULL_DATA.identityInfo,
        panNumber: [
          { sequence: '1', idNumber: 'ABCPE1234F' },
          { sequence: '2', idNumber: 'ABCDE1234F' },
        ],
      },
    }),
    '155 of 3000 recent prod successes had 2-3 PANs.',
  ),
  preset(
    'success_no_pan',
    '200 Data pulled: no PAN on file (no prefill)',
    ['prod'],
    pullSuccess({
      reportOrderNumber: '1234567890',
      personalInfo: { ...PERSONAL_INFO, gender: 'Female', totalIncome: '', occupation: '' },
      phoneInfo: [{ sequence: '1', reportedDate: '2026-08-31', typeCode: 'M', number: '9999999999' }],
      emailInfo: [],
      identityInfo: IDENTITY_EMPTY,
      addressInfo: [],
    }),
    'panNumber is [] (109 of 3000). LookupService.pullUserDetailsByMobile returns null.',
  ),
  preset(
    'success_address_types',
    '200 Data pulled: mixed address types (Military newest, Owns,Primary older, Permanent)',
    ['prod'],
    pullSuccess({
      addressInfo: [
        address('1', 'Military', '2026-09-30', '1 TEST CANTONMENT PUNE', 'MAHARASHTRA', '411001'),
        address('2', 'Owns,Permanent', '2026-08-31', '3 TEST ROAD JAIPUR', 'RJ', '302001'),
        address('3', 'Owns,Primary', '2025-06-30'),
        address('4', 'Office', '2024-01-31', '4 TEST PARK HYDERABAD', 'TS', '500001'),
      ],
    }),
    'core-server prefers any type containing Primary, then the newest non-Military one.',
  ),
  preset(
    'success_untyped_and_military',
    '200 Data pulled: only Military and untyped addresses',
    ['prod'],
    pullSuccess({
      addressInfo: [
        address('1', 'Military', '2026-09-30', '1 TEST CANTONMENT PUNE', 'MAHARASHTRA', '411001'),
        address('2', '', '2026-01-31', '2 TEST LANE TEST NAGAR PUNE', '', ''),
      ],
    }),
    'Untyped addresses are the most common (6568 of 9165). This one has empty state and postal.',
  ),
  preset('success_no_address', '200 Data pulled: addressInfo empty', ['prod'], pullSuccess({ addressInfo: [] })),
  preset('success_no_email', '200 Data pulled: emailInfo empty', ['prod'], pullSuccess({ emailInfo: [] })),
  preset(
    'success_third_gender',
    '200 Data pulled: gender Third Gender, no occupation or income',
    ['prod'],
    pullSuccess({ personalInfo: { ...PERSONAL_INFO, gender: 'Third Gender', totalIncome: 'No-hit', occupation: '' } }),
  ),
  preset(
    'success_lowercase_transgender',
    '200 Data pulled: gender transgender (lowercase)',
    ['prod'],
    pullSuccess({ personalInfo: { ...PERSONAL_INFO, gender: 'transgender' } }),
  ),
  preset(
    'no_record_found',
    '200 Consumer not found in bureau (success_no_record_found)',
    ['prod'],
    { decentroTxnId: '{{hex32}}', status: 'SUCCESS', responseCode: 'S00000', message: 'Consumer not found in bureau', data: {}, responseKey: 'success_no_record_found' },
    'Current no-record shape since 2026-08-10 (2315 rows).',
  ),
  preset(
    'no_record_legacy_key',
    '200 Consumer not found in bureau (legacy key success_customer_data_pull)',
    ['prod'],
    { decentroTxnId: '{{hex32}}', status: 'SUCCESS', responseCode: 'S00000', message: 'Consumer not found in bureau', data: {}, responseKey: 'success_customer_data_pull' },
    'No-record shape until 2026-08-10 (1547 rows): success key with empty data.',
  ),
  pullError(
    'unable_to_fetch',
    '422 Unable to fetch details from given mobile number (E00045)',
    422,
    'error_provider_error',
    'E00045',
    'Unable to fetch details from given mobile number.',
    ['prod'],
    `1324 rows since 2026-09-17. ${PULL_ERROR_NOTE}`,
  ),
  pullError('provider_downtime', '422 Provider downtime (error_provider_error E00045)', 422, 'error_provider_error', 'E00045', DOWNTIME, ['prod'], PULL_ERROR_NOTE),
  pullError('unexpected_response', '422 Provider downtime (error_unexpected_response E00045)', 422, 'error_unexpected_response', 'E00045', DOWNTIME, ['prod'], PULL_ERROR_NOTE),
  pullError(
    'phone_mismatch',
    '422 Phone does not match with credit file (E00000, providerMessage)',
    422,
    'error_provider_error',
    'E00000',
    'Inquiry parameters:Phone does not match with credit file ~ Phones:|XXXXX12345',
    ['prod'],
    undefined,
    true,
  ),
  pullError(
    'provider_exception',
    '422 Exception Message: For input string "ERROR" (E00000, providerMessage)',
    422,
    'error_provider_error',
    'E00000',
    'Exception Message: For input string: "ERROR"',
    ['prod'],
    undefined,
    true,
  ),
  pullError(
    'first_name_invalid',
    '422 First Name is either too long or contains some invalid characters (E00000)',
    422,
    'error_provider_error',
    'E00000',
    'First Name is either too long or contains some invalid characters.',
    ['prod'],
    undefined,
    true,
  ),
  pullError('unexpected_error', '422 Unexpected error occurred (E00000, providerMessage)', 422, 'error_provider_error', 'E00000', 'Unexpected error occurred', ['prod'], undefined, true),
  pullError(
    'unsanitized_values',
    '400 Unsanitized values detected for key(s): name',
    400,
    'error_unsanitized_values',
    'E00009',
    'Unsanitized values detected for key(s): name. Kindly sanitize the corresponding values by removing special characters such as . @ # $ % ^ & * ! ; : \' " ~ ` ? = + ) ( and retry.',
    ['prod'],
    'From an older core-server build that sent name.',
  ),
  ...DOCS_400S.map(([key, code, message]) => pullError(key.replace(/^error_/, ''), `400 ${key} (${code})`, 400, key, code, message, ['docs'], DOCS_TEXT)),
  pullError('unauthorized_module', '401 error_unauthorized_module (E00030)', 401, 'error_unauthorized_module', 'E00030', 'Unauthorized module access.', ['docs'], DOCS_TEXT),
  unauthorizedClientId,
  invalidClientSecret,
  gatewayTimeout('Prod stored the HTML string as the raw response; with no body core-server returns null and saves nothing.'),
];

const dataPull: Endpoint = {
  id: 'decentro.data_pull',
  flow: FLOW,
  partner: 'Decentro',
  method: 'POST',
  host: KYC_HOST,
  path: '/v2/financial_services/data/pull',
  title: 'Customer data pull: mobile number to bureau identity (PAN prefill)',
  caller: 'DecentroService.pullCustomerData (decentro.service.ts:362)',
  trigger: 'USER_CREATED, POST /v1/users/populate-details, LAMF masked PAN (via LookupService.pullUserDetailsByMobile). Cached per mobile in decentro_customer_data_pull',
  reads: [
    'decentroTxnId, status, responseCode, responseKey, message',
    'data.reportOrderNumber',
    'data.identityInfo.panNumber[0].idNumber',
    'data.personalInfo.fullName, dob, gender',
    'data.emailInfo[0].emailAddress',
    'data.addressInfo[].address, state, type, postal, reportedDate',
  ],
  docs: 'https://docs.decentro.tech/reference/financial_api-customer-data-pull',
  defaultPreset: 'success_with_pan',
  presets: pullPresets,
};

// ---------------------------------------------------------------- Reverse penny drop: create intent

function rpdError(id: string, label: string, status: number, message: string, responseKey: string | null, source: Source[], note?: string, code?: string): Preset {
  const body: Record<string, unknown> = { decentro_txn_id: '{{hex32}}', api_status: 'FAILURE', message };
  if (responseKey) body.response_key = responseKey;
  if (code) body.response_code = code;
  return preset(id, label, source, body, note, status);
}

const INTENT_NOTE = 'core-server marks the attempt ERROR and returns 502 to the app.';

const intentSuccess = (data: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  decentro_txn_id: '{{res.id}}',
  api_status: 'SUCCESS',
  message: 'Validation Link created Successfully.',
  response_key: 'success_validation_link_created',
  ...extra,
  data,
});

const MOCK_LINK = '{{mock}}/mock-pages/upi/{{res.id}}';

const INTENT_DOCS_400S: Array<[string, string]> = [
  ['error_duplicate_reference_id', 'Duplicate reference ID.'],
  ['error_output_type_conflict', 'Only one of generate_qr and generate_psp_uri can be true.'],
  ['error_invalid_redirect_url', 'Invalid redirect URL.'],
  ['error_invalid_consumer_urn', 'Invalid consumer URN.'],
  ['error_invalid_expiry_time', 'Expiry time should be between 1 and 60 minutes.'],
  ['error_incorrect_length_reference_id', 'Reference ID should be between 5 and 50 characters.'],
  ['error_unsanitized_values', 'Unsanitized values detected.'],
  ['error_malformed_request', 'Malformed request.'],
];

const intentPresets: Preset[] = [
  preset(
    'success_mock_link',
    '200 Validation link created (mock UPI page)',
    ['prod'],
    intentSuccess({ validation_link: MOCK_LINK }),
    'Prod shape (no response_code). The link opens the mock 5-second UPI page that sets the payment outcome.',
  ),
  preset(
    'success_decpay_link',
    '200 Validation link created (real-style decpay.in link)',
    ['prod'],
    intentSuccess({ validation_link: 'https://decpay.in/pay/link/rpd/abcd1efgh2' }),
    'Exactly what prod returns. core-server passes it through, but it cannot complete locally: status stays PENDING.',
  ),
  preset(
    'success_with_response_code',
    '200 Validation link created (docs shape with response_code S00000)',
    ['docs'],
    intentSuccess({ validation_link: MOCK_LINK }, { response_code: 'S00000' }),
  ),
  preset(
    'success_psp_uris',
    '200 Validation link created with PSP URIs (generate_psp_uri true)',
    ['docs'],
    intentSuccess({
      validation_link: MOCK_LINK,
      gpay_uri: 'tez://upi/pay?pa=decentro@yesbank&pn=Decentro&tr={{res.id}}&am=1.00&cu=INR',
      phonepe_uri: 'phonepe://pay?pa=decentro@yesbank&pn=Decentro&tr={{res.id}}&am=1.00&cu=INR',
      paytm_uri: 'paytmmp://pay?pa=decentro@yesbank&pn=Decentro&tr={{res.id}}&am=1.00&cu=INR',
    }),
    'core-server sends generate_psp_uri false and ignores these. URI parameters are illustrative.',
  ),
  rpdError('provider_error', '422 Unexpected response received from the provider', 422, 'Unexpected response received from the provider', 'error_provider_error', ['prod'], `130 rows (2026-09-06..09). ${INTENT_NOTE}`),
  rpdError(
    'provider_downtime',
    '422 Provider downtime (no response_key)',
    422,
    'Provider is going through a downtime. Please try again after sometime',
    null,
    ['prod'],
    `61 rows. ${INTENT_NOTE}`,
  ),
  rpdError(
    'insufficient_commission_balance',
    '422 Insufficient commission balance',
    422,
    'Insufficient commission balance/credits to initiate RPD validation.',
    'error_insufficient_commission_balance',
    ['prod'],
    `37 rows (2026-07-26..27). ${INTENT_NOTE}`,
  ),
  rpdError(
    'request_uninitialized',
    '422 Could not generate a payment link with eligible providers',
    422,
    'Could not generate a payment link with eligible providers',
    'error_request_uninitialized',
    ['prod'],
    INTENT_NOTE,
  ),
  rpdError('provider_error_docs', '422 error_provider_error with response_code E00012', 422, 'Unexpected response received from the provider', 'error_provider_error', ['docs'], INTENT_NOTE, 'E00012'),
  preset(
    'decentro_error',
    '500 Internal Server Error (error_decentro_error)',
    ['prod'],
    { response_key: 'error_decentro_error', response_message: 'Internal Server Error' },
    `No decentro_txn_id, api_status or message. Burst of 16 on 2026-10-10. ${INTENT_NOTE}`,
    500,
  ),
  ...INTENT_DOCS_400S.map(([key, message]) => rpdError(key.replace(/^error_/, ''), `400 ${key}`, 400, message, key, ['docs'], `${DOCS_TEXT} ${INTENT_NOTE}`, 'E00009')),
  rpdError('account_disabled', '403 error_account_disabled', 403, 'Your account has been disabled.', 'error_account_disabled', ['docs', 'unverified'], `Key from docs; HTTP status and text unverified. ${INTENT_NOTE}`),
  rpdError('invalid_client_id', '401 error_invalid_client_id', 401, 'Invalid client ID.', 'error_invalid_client_id', ['docs'], `${DOCS_TEXT} ${INTENT_NOTE}`),
  rpdError('invalid_client_secret', '401 error_invalid_client_secret', 401, 'Invalid client secret.', 'error_invalid_client_secret', ['docs'], `${DOCS_TEXT} ${INTENT_NOTE}`),
  gatewayTimeout(INTENT_NOTE),
];

/** Keeps the link at the top level of the stored transaction so the mock UPI page and the dashboard can find it. */
function recordValidationLink({ response, object }: AfterSuccessInput): void {
  const link = (response as { data?: { validation_link?: unknown } } | null)?.data?.validation_link;
  if (object && typeof link === 'string') saveObject('rpd_transaction', { id: object.id, validation_link: link });
}

const rpdIntent: Endpoint = {
  id: 'decentro.rpd_intent',
  flow: FLOW,
  partner: 'Decentro',
  method: 'POST',
  host: PAYMENTS_HOST,
  path: '/v3/payments/rpd/intent',
  title: 'Reverse penny drop: create a Rs 1 UPI validation link',
  caller: 'DecentroService.createRpdIntent (decentro.service.ts:685)',
  trigger: 'POST /v1/bank/verification/initiate',
  reads: ['data.validation_link (fallback validation_link)', 'decentro_txn_id', 'response_key', 'message'],
  docs: 'https://docs.decentro.tech/reference/penny-pull-intent-api-pa',
  resource: { type: 'rpd_transaction', op: 'create', storeResponse: false },
  defaultPreset: 'success_mock_link',
  presets: intentPresets,
  afterSuccess: recordValidationLink,
};

// ---------------------------------------------------------------- Reverse penny drop: transaction status

function statusEnvelope(data: Record<string, unknown>): Record<string, unknown> {
  return {
    decentro_txn_id: '{{hex32}}',
    api_status: 'SUCCESS',
    message: 'Transaction status retrieved successfully',
    response_key: 'success_transaction_status_fetched',
    data: { request_decentro_txn_id: '{{res.id}}', ...data },
  };
}

const SUCCESS_DESCRIPTION = 'Validation was successfully performed';
const FAILED_DESCRIPTION = 'Validation request failed';

function paid(accountType: string | null, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const data: Record<string, unknown> = {
    transaction_status: 'SUCCESS',
    transaction_status_description: SUCCESS_DESCRIPTION,
    bank_reference_number: '512345678901',
    npci_txn_id: 'YBL0123456789abcdef0123456789abcdef',
    transaction_authentication_timestamp: '{{today}}T13:27:10.000000',
    payer_account_ifsc: 'HDFC0000001',
    payer_account_number: 'XXXXXXXX1234',
    payer_account_type: accountType,
    payer_name: 'Test User',
    payer_vpa: 'testuser@upi',
    ...overrides,
  };
  return statusEnvelope(Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)));
}

function failed(errorKey: string, providerMessage: string | null, withTimestamp = true, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return statusEnvelope({
    transaction_status: 'FAILED',
    transaction_status_description: FAILED_DESCRIPTION,
    bank_reference_number: '512345678902',
    npci_txn_id: 'AXL0123456789abcdef0123456789abcdef',
    payer_vpa: 'testuser@upi',
    error_key: errorKey,
    provider_message: providerMessage,
    ...(withTimestamp ? { transaction_authentication_timestamp: '{{today}}T10:15:00.000000' } : {}),
    ...extra,
  });
}

const FAILED_NOTE = "core-server only treats 'FAILURE' as terminal, so FAILED leaves the attempt CREATED until the 60-minute local expiry (real core-server bug).";

const PROD_FAILURES: Array<[string, string, string, string]> = [
  ['failed_insufficient_balance', 'error_provider_error', 'Provider Error: Insufficient balance in the account to process the request.', '215 in 7 days'],
  ['failed_debit_unsuccessful', 'error_provider_error', 'Provider Error: The debit attempt was unsuccessful. Please check your credentials and retry.', '149 in 7 days'],
  ['failed_provider_logging_error', 'error_provider_error', 'Provider Error: We faced an unexpected error when logging the request with the service provider. Please try again.', '105 in 7 days'],
  ['failed_validation_blocked', 'error_validation_blocked', 'Transaction not permitted by the beneficiary bank.', '99 in 7 days'],
];

const DOCS_FAILURE_KEYS = ['error_at_beneficiary_bank', 'error_at_payer_psp', 'error_at_payee_psp', 'error_at_npci'];

const STORED_FIELDS = [
  'transaction_status',
  'transaction_status_description',
  'bank_reference_number',
  'npci_txn_id',
  'transaction_authentication_timestamp',
  'payer_account_ifsc',
  'payer_account_number',
  'payer_account_type',
  'payer_name',
  'payer_vpa',
  'error_key',
  'provider_message',
];

const statusPresets: Preset[] = [
  preset(
    'stored',
    '200 Status from the stored transaction (PENDING until the mock UPI page is completed)',
    ['prod', 'code'],
    statusEnvelope(Object.fromEntries(STORED_FIELDS.map((field) => [field, `{{res.${field}}}`]))),
    'Follows the outcome chosen on the mock UPI page. Unlike prod, unset payer fields come back as null instead of being omitted.',
  ),
  preset(
    'pending',
    '200 PENDING: Validation is pending',
    ['prod'],
    statusEnvelope({ transaction_status: 'PENDING', transaction_status_description: 'Validation is pending' }),
    '2644 of 3412 polls in 7 days. core-server keeps polling until the 60-minute local expiry.',
  ),
  preset(
    'pending_with_reference_id',
    '200 PENDING with reference_id (docs shape)',
    ['docs'],
    statusEnvelope({ transaction_status: 'PENDING', transaction_status_description: 'Validation is pending', reference_id: '{{res.reference_id}}' }),
  ),
  preset('success_savings', '200 SUCCESS: savings account', ['prod'], paid('SAVINGS'), '180 in 7 days. core-server marks SUCCESS and creates the bank account.'),
  preset(
    'success_ppiwallet',
    '200 SUCCESS: PPI wallet (alphanumeric account number)',
    ['prod'],
    paid('PPIWALLET', { npci_txn_id: 'PTM0123456789abcdef0123456789abcdef', payer_account_ifsc: 'PYTM0123456', payer_account_number: 'PYTM0A1B2C3D4E5F' }),
  ),
  preset('success_current', '200 SUCCESS: current account', ['prod'], paid('CURRENT')),
  preset(
    'success_legacy_no_type_no_timestamp',
    '200 SUCCESS without payer_account_type and timestamp',
    ['prod'],
    paid(null, { payer_account_type: undefined, transaction_authentication_timestamp: undefined }),
    'Older shape (835 stored rows). pennyCollectedOn stays null.',
  ),
  preset(
    'success_kotak_ifsc_override',
    '200 SUCCESS with IFSC KKBK0811000 (core-server rewrites to KKBK0000811)',
    ['code'],
    paid('SAVINGS', { payer_account_ifsc: 'KKBK0811000' }),
    'Exercises RPD_IFSC_OVERRIDES in markRpdSuccess.',
  ),
  preset(
    'success_without_payer_bank',
    '200 SUCCESS without payer account number or IFSC',
    ['code'],
    paid(null, { payer_account_type: undefined, payer_account_ifsc: undefined, payer_account_number: undefined }),
    'core-server marks SUCCESS but logs an error and emits no DECENTRO_RPD_SUCCEEDED, so no bank account is created.',
  ),
  preset(
    'success_with_provider_message',
    '200 SUCCESS with provider_message (docs shape)',
    ['docs'],
    paid('SAVINGS', { provider_message: 'Your transaction is successful' }),
  ),
  ...PROD_FAILURES.map(([id, key, message, count]) =>
    preset(id, `200 FAILED: ${message}`, ['prod'], failed(key, message), `${count}. ${FAILED_NOTE}`),
  ),
  preset(
    'failed_validation_blocked_no_timestamp',
    '200 FAILED: not permitted by beneficiary bank, no timestamp',
    ['prod'],
    failed('error_validation_blocked', 'Transaction not permitted by the beneficiary bank.', false, { npci_txn_id: 'YBL0123456789abcdef0123456789abcdef', bank_reference_number: '512345678903' }),
    `46 in 7 days. ${FAILED_NOTE}`,
  ),
  preset(
    'failed_remitter_bank_docs',
    '200 FAILED: error_at_remitter_bank, DEBIT HAS BEEN FAILED (docs, empty payer fields)',
    ['docs'],
    failed('error_at_remitter_bank', 'DEBIT HAS BEEN FAILED', true, { payer_name: '', payer_account_number: '', payer_account_ifsc: '', payer_account_type: '' }),
    FAILED_NOTE,
  ),
  ...DOCS_FAILURE_KEYS.map((key) =>
    preset(`failed_${key.replace(/^error_/, '')}`, `200 FAILED: ${key}`, ['docs'], failed(key, null), `provider_message text not documented. ${FAILED_NOTE}`),
  ),
  preset(
    'failure_code_expected',
    "200 FAILURE (the value core-server checks for, not what Decentro sends)",
    ['code'],
    statusEnvelope({ transaction_status: 'FAILURE', transaction_status_description: FAILED_DESCRIPTION, error_key: 'error_provider_error', provider_message: 'Provider Error: Insufficient balance in the account to process the request.' }),
    'core-server marks the attempt FAILURE immediately.',
  ),
  preset(
    'expired',
    '200 EXPIRED: Validation link expired',
    ['prod'],
    statusEnvelope({ transaction_status: 'EXPIRED', transaction_status_description: 'Validation link expired' }),
    'Only 2 prod rows. core-server marks the attempt EXPIRED.',
  ),
  ...(['DEEMED', 'REFUND_INITIATED', 'REFUNDED', 'REFUND_FAILED'] as const).map((value) =>
    preset(
      value.toLowerCase(),
      `200 ${value}`,
      ['docs'],
      statusEnvelope({ transaction_status: value, transaction_status_description: `Transaction ${value.toLowerCase().replace('_', ' ')}` }),
      'Documented status; description text paraphrased. core-server leaves the attempt CREATED until expiry.',
    ),
  ),
  rpdError(
    'missing_txn_id',
    '400 error_missing_key_decentro_txn_id_and_company_reference_id',
    400,
    'Either decentro_txn_id or company_reference_id is required.',
    'error_missing_key_decentro_txn_id_and_company_reference_id',
    ['docs'],
    `${DOCS_TEXT} core-server catches every non-2xx, keeps the attempt CREATED until expiry.`,
  ),
  rpdError('empty_txn_id', '400 error_empty_decentro_txn_id', 400, 'decentro_txn_id cannot be empty.', 'error_empty_decentro_txn_id', ['docs'], DOCS_TEXT),
  rpdError('invalid_txn_id', '400 error_invalid_decentro_txn_id', 400, 'Invalid decentro_txn_id.', 'error_invalid_decentro_txn_id', ['docs'], DOCS_TEXT),
  rpdError('no_transaction_found', '404 error_no_transaction_found', 404, 'No transaction found.', 'error_no_transaction_found', ['docs', 'unverified'], 'Key from docs; HTTP status and text unverified.'),
  rpdError('invalid_client_secret', '401 error_invalid_client_secret', 401, 'Invalid client secret.', 'error_invalid_client_secret', ['docs'], DOCS_TEXT),
  preset(
    'decentro_error',
    '500 Internal Server Error (error_decentro_error)',
    ['unverified'],
    { response_key: 'error_decentro_error', response_message: 'Internal Server Error' },
    'Shape seen in prod on the intent API, never on status.',
    500,
  ),
  gatewayTimeout('core-server treats it like PENDING.'),
];

/** The status envelope carries its own decentro_txn_id; keep the stored one pointing at the intent. */
function keepIntentTxnId({ object }: AfterSuccessInput): void {
  if (object) saveObject('rpd_transaction', { id: object.id, decentro_txn_id: object.id });
}

const rpdStatus: Endpoint = {
  id: 'decentro.rpd_status',
  flow: FLOW,
  partner: 'Decentro',
  method: 'GET',
  host: PAYMENTS_HOST,
  path: '/v3/payments/transaction/status',
  title: 'Reverse penny drop: transaction status (payer account details)',
  caller: 'DecentroService.fetchRpdTransactionStatus (decentro.service.ts:922)',
  trigger: 'GET /v1/bank/verification/status (polled by the app while the attempt is CREATED)',
  reads: [
    'data.transaction_status (SUCCESS / FAILURE / EXPIRED)',
    'data.payer_name, payer_vpa, payer_account_number, payer_account_ifsc',
    'data.bank_reference_number, data.transaction_authentication_timestamp',
  ],
  docs: 'https://docs.decentro.tech/reference/get-transaction-status-basic',
  resource: { type: 'rpd_transaction', op: 'get', idFrom: 'query', idKey: 'decentro_txn_id', storeResponse: false },
  defaultPreset: 'stored',
  presets: statusPresets,
  afterSuccess: keepIntentTxnId,
};

export const decentroFlow: Flow = {
  name: 'Decentro',
  description:
    'PAN details, mobile-to-PAN data pull and reverse penny drop bank verification, reached through HTTPS_PROXY. core-server caches PAN and data-pull answers (errors included) per PAN / mobile, so use a fresh PAN or mobile to see another preset.',
  resources: [
    {
      type: 'rpd_transaction',
      idPrefix: '',
      sample: {
        id: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
        decentro_txn_id: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
        reference_id: '3f2a9c1e7b4d4e0f9a8b6c5d4e3f2a1b',
        consumer_urn: 'mock_consumer_urn',
        transaction_status: 'PENDING',
        transaction_status_description: 'Validation is pending',
        payer_name: null,
        payer_vpa: null,
        payer_account_number: null,
        payer_account_ifsc: null,
        payer_account_type: null,
        bank_reference_number: null,
        npci_txn_id: null,
        transaction_authentication_timestamp: null,
        error_key: null,
        provider_message: null,
        validation_link: null,
      },
    },
  ],
  endpoints: [panValidate, dataPull, rpdIntent, rpdStatus],
};
