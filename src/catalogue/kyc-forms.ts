import { publicUrl } from '../net.ts';
import { saveObject, type PartnerObject } from '../engine/store.ts';
import { render } from '../engine/template.ts';
import { jwtInvalid, jwtMissing, poaError, poaFailures, poaServerError, poaValidation, rateLimited, serviceUnavailable } from './common.ts';
import type { Endpoint, Flow, Preset, Source } from './types.ts';

const FLOW = 'KYC forms';
const DOCS = 'https://poa.cybrilla.com/docs/additional-apis/kyc-forms';
const NOW = '{{now_compact}}';
/** Cybrilla expires a form 7 days after review; the template language has no timestamp offset, so the time is fixed. */
const EXPIRES = '{{in_7_days}}T23:59:59+0530';
const FETCH_URL = '{{mock}}/mock-pages/digilocker/{{res.id}}';
const ESIGN_URL = '{{mock}}/mock-pages/esign/{{res.id}}';

/** Every requirement Cybrilla lists for a bare form, in sandbox order. */
const ALL_FIELDS = [
  'email_address',
  'phone_number',
  'gender',
  'marital_status',
  'father_name',
  'spouse_name',
  'occupation_type',
  'address',
  'citizenship_countries',
  'nationality_country',
  'place_of_birth',
  'income_slab',
  'pep_details',
  'tax_residency_other_than_india',
  'identity_proof',
  'signature',
  'residential_status',
  'geolocation',
];

/** Request fields Cybrilla echoes on create (unsent ones come back null). */
const ECHOED_FIELDS = [
  'type',
  'pan',
  'name',
  'date_of_birth',
  'email_address',
  'phone_number',
  'proof_details_callback_url',
  'esign_callback_url',
  'gender',
  'marital_status',
  'father_name',
  'spouse_name',
  'occupation_type',
  'aadhaar_number',
  'citizenship_countries',
  'nationality_country',
  'country_of_birth',
  'place_of_birth',
  'income_slab',
  'pep_details',
  'tax_residency_other_than_india',
  'non_indian_tax_residency_1',
  'non_indian_tax_residency_2',
  'non_indian_tax_residency_3',
  'residential_status',
  'geolocation',
];

const noProof = { proof_type: null };
const aadhaarProof = { proof_type: 'aadhaar' };
const noEsign = { esign_url: null, status: null };
const proof = (status: 'pending' | 'fetched' | 'failed') => ({ fetch_url: FETCH_URL, status });
const needs = (...fields: string[]) => ({ fields_needed: fields });

function form(overrides: Record<string, unknown>): Record<string, unknown> {
  return { '...': '{{res}}', updated_at: NOW, ...overrides };
}

/** Eligibility review passed: form is `created`, DigiLocker link issued, waiting on `fieldsNeeded`. */
function reviewed(fieldsNeeded: string[], overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return form({
    status: 'created',
    reason: null,
    proof_details: proof('pending'),
    identity: noProof,
    address: noProof,
    requirements: needs(...fieldsNeeded),
    signature_provided: !fieldsNeeded.includes('signature'),
    esign_details: noEsign,
    review_completed_at: NOW,
    awaiting_esign_at: null,
    awaiting_submission_at: null,
    submitted_at: null,
    failed_at: null,
    expires_at: EXPIRES,
    ...overrides,
  });
}

/** DigiLocker proof fetched (Aadhaar for identity and address). */
function proofFetched(fieldsNeeded: string[], overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return reviewed(fieldsNeeded, { proof_details: proof('fetched'), identity: aadhaarProof, address: aadhaarProof, ...overrides });
}

const awaitingEsignOverrides = {
  status: 'awaiting_esign',
  esign_details: { esign_url: ESIGN_URL, status: 'pending' },
  awaiting_esign_at: NOW,
};

const awaitingSubmissionOverrides = {
  status: 'awaiting_submission',
  esign_details: { esign_url: ESIGN_URL, status: 'successful' },
  awaiting_esign_at: NOW,
  awaiting_submission_at: NOW,
};

/** Failed during eligibility review: nothing past the basics is set. */
function failedAtReview(reason: string | null): Record<string, unknown> {
  return form({
    status: 'failed',
    reason,
    proof_details: null,
    identity: noProof,
    address: noProof,
    requirements: null,
    signature_provided: false,
    esign_details: noEsign,
    review_completed_at: null,
    awaiting_esign_at: null,
    awaiting_submission_at: null,
    submitted_at: null,
    failed_at: NOW,
    expires_at: null,
  });
}

const underReview = {
  status: 'under_review',
  reason: null,
  proof_details: null,
  identity: noProof,
  address: noProof,
  requirements: null,
  signature_provided: false,
  esign_details: noEsign,
  review_completed_at: null,
  awaiting_esign_at: null,
  awaiting_submission_at: null,
  submitted_at: null,
  failed_at: null,
  expires_at: null,
};

function ok(id: string, label: string, source: Source[], body: unknown, note?: string): Preset {
  return { id, label, source, status: 200, body, note };
}

function noted(preset: Preset, note: string): Preset {
  return { ...preset, note };
}

function missing(field: string, message: string): { field: string; message: string } {
  return { field, message };
}

/** What Cybrilla's requirements would be for this stored form (fields left empty on create are asked for again). */
function fieldsNeeded(object: PartnerObject): string[] {
  const empty = (value: unknown) => value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
  return ALL_FIELDS.filter((field) => {
    if (field === 'address' || field === 'identity_proof') return true;
    if (field === 'signature') return object.signature_provided !== true;
    if (field === 'father_name' || field === 'spouse_name') return empty(object.father_name) && empty(object.spouse_name);
    return empty(object[field]);
  });
}

const jwtGarbage: Preset = {
  id: 'unauthorized_garbage_token',
  label: '401 Bearer token is not a JWT',
  source: ['sandbox'],
  status: 401,
  headers: { 'content-type': 'application/json;charset=ISO-8859-1' },
  body: { error: { code: null, errors: null, message: "The string 'i?' doesn't have a valid JSON format.", status: 401 } },
};

/** Shared failures for calls without a JSON body (GET, multipart signature). */
const bodylessFailures: Preset[] = [rateLimited, jwtMissing, jwtInvalid, jwtGarbage, poaServerError, serviceUnavailable];

const reads = [
  'id',
  'type',
  'status',
  'reason',
  'signature_provided',
  'proof_details.status',
  'proof_details.fetch_url',
  'esign_details.esign_url',
  'esign_details.status',
  'requirements.fields_needed[]',
  'marital_status',
  'nationality_country',
  'review_completed_at',
  'awaiting_esign_at',
  'awaiting_submission_at',
  'submitted_at',
  'failed_at',
  'expires_at',
];

const createUnderReview = {
  '...': '{{res}}',
  ...Object.fromEntries(ECHOED_FIELDS.map((field) => [field, `{{req.${field}}}`])),
  ...underReview,
};

const createPresets: Preset[] = [
  ok(
    'under_review',
    '200 Under review (eligibility check runs; core-server polls GET 3 x 1.2 s)',
    ['prod', 'sandbox'],
    createUnderReview,
    'Sent fields are echoed, unsent ones are null. The mock then completes the review: the stored form becomes `created` with a DigiLocker link and requirements for whatever was left empty.',
  ),
  poaValidation('missing_type', '400 type is mandatory', [missing('type', 'type is mandatory')], ['sandbox']),
  poaValidation(
    'invalid_type',
    "400 Unsupported type 'renew'",
    [missing('type', "Unsupported value 'renew'. Supports one of [fresh, modify] and its case sensitive")],
    ['sandbox'],
  ),
  poaValidation('missing_pan', '400 pan is mandatory', [missing('pan', 'pan is mandatory')], ['sandbox']),
  poaValidation('invalid_pan', '400 not a valid pan', [missing('pan', 'not a valid pan')], ['sandbox']),
  poaValidation(
    'missing_name_dob_callbacks',
    '400 name, date_of_birth and both callback URLs missing',
    [
      missing('date_of_birth', 'date_of_birth is mandatory'),
      missing('esign_callback_url', 'must not be blank'),
      missing('name', 'name is mandatory'),
      missing('proof_details_callback_url', 'must not be blank'),
    ],
    ['sandbox'],
  ),
  poaValidation('invalid_dob', '400 invalid date of birth', [missing('date_of_birth', 'invalid date of birth')], ['sandbox']),
  poaValidation('invalid_name', '400 not a valid name (special characters)', [missing('name', 'not a valid name')], ['sandbox']),
  poaValidation(
    'invalid_gender',
    "400 Unsupported gender 'm'",
    [missing('gender', "Unsupported value 'm'. Supports one of [male, female, transgender] and its case sensitive")],
    ['sandbox'],
  ),
  noted(
    poaValidation(
      'father_name_required',
      '400 father_name must not be empty when not married',
      [missing('father_name', 'must not be empty when marital status is not married')],
      ['sandbox'],
    ),
    'Seen on PATCH; create runs the same field validation. Happens when an unmarried user has only a spouse name.',
  ),
  noted(
    poaValidation(
      'invalid_income_slab',
      '400 income_slab not in the allowed list',
      [
        missing(
          'income_slab',
          'should be one of upto_1lakh, above_1lakh_upto_5lakh, above_5lakh_upto_10lakh, above_10lakh_upto_25lakh, above_25lakh_upto_1cr, above_1cr',
        ),
      ],
      ['sandbox'],
    ),
    'Seen on PATCH; create runs the same field validation.',
  ),
  noted(
    poaValidation(
      'geolocation_outside_india',
      '400 Coordinates are outside India',
      [missing('geolocation', 'Coordinates are outside India')],
      ['sandbox'],
    ),
    'Seen on PATCH; create runs the same field validation.',
  ),
  poaValidation(
    'empty_body',
    '400 Empty body (6 mandatory fields missing)',
    [
      missing('date_of_birth', 'date_of_birth is mandatory'),
      missing('name', 'name is mandatory'),
      missing('esign_callback_url', 'must not be blank'),
      missing('type', 'type is mandatory'),
      missing('pan', 'pan is mandatory'),
      missing('proof_details_callback_url', 'must not be blank'),
    ],
    ['sandbox'],
  ),
  jwtGarbage,
  ...poaFailures,
];

const getPresets: Preset[] = [
  ok(
    'current_state',
    '200 Current state of the form (follows create, PATCH, signature and the hosted pages)',
    ['sandbox'],
    { '...': '{{res}}' },
    'Right after create this is `created` + DigiLocker pending + requirements for what was left empty.',
  ),
  ok('under_review', '200 Still under review (core-server stops polling: KYC_UNDER_REVIEW)', ['prod', 'sandbox'], form(underReview)),
  ok(
    'created_needs_signature',
    '200 Created: DigiLocker pending, needs address + identity_proof + signature (signature upload, then DigiLocker)',
    ['prod', 'sandbox'],
    reviewed(['address', 'identity_proof', 'signature']),
    'Most common prod requirements set (62 forms).',
  ),
  ok(
    'created_needs_geolocation',
    '200 Created: also needs geolocation (core-server PATCHes; MISSING_REQUIRED_FIELDS if user has no location)',
    ['prod'],
    reviewed(['address', 'identity_proof', 'signature', 'geolocation']),
  ),
  ok(
    'created_all_fields_needed',
    '200 Created: all 18 fields needed (minimal create; core-server PATCHes the full profile)',
    ['sandbox'],
    reviewed(ALL_FIELDS),
  ),
  ok(
    'created_parent_name_needed',
    '200 Created: father_name / spouse_name needed (PATCH, else missing fatherName + spouseName)',
    ['code'],
    reviewed(['father_name', 'spouse_name', 'address', 'identity_proof', 'signature']),
  ),
  ok(
    'created_contact_needed',
    '200 Created: email_address + phone_number needed (PATCH, else missing email + mobile)',
    ['code'],
    reviewed(['email_address', 'phone_number', 'address', 'identity_proof', 'signature']),
  ),
  ok(
    'created_profile_needed',
    '200 Created: gender, marital, occupation, income, PEP needed (PATCH, else missing profile fields)',
    ['code'],
    reviewed(['gender', 'marital_status', 'occupation_type', 'address', 'income_slab', 'pep_details', 'identity_proof', 'signature']),
  ),
  ok(
    'created_unmapped_fields_needed',
    '200 Created: citizenship / nationality / birthplace / tax residency / residential status needed',
    ['code'],
    reviewed([
      'address',
      'citizenship_countries',
      'nationality_country',
      'place_of_birth',
      'tax_residency_other_than_india',
      'identity_proof',
      'signature',
      'residential_status',
    ]),
    'core-server has no user-field mapping for these, so the raw FP names surface as missingFields.',
  ),
  ok(
    'created_signed_proof_pending',
    '200 Created: signature provided, DigiLocker pending (core-server redirects to DigiLocker)',
    ['prod', 'sandbox'],
    reviewed(['address', 'identity_proof']),
    '32 prod forms had this requirements set.',
  ),
  ok(
    'created_signed_needs_geolocation',
    '200 Created: signature provided, geolocation still needed',
    ['code'],
    reviewed(['address', 'identity_proof', 'geolocation']),
  ),
  ok(
    'proof_fetched_needs_signature',
    '200 Created: DigiLocker fetched (Aadhaar), signature still needed',
    ['docs'],
    proofFetched(['signature']),
  ),
  ok(
    'proof_fetched_signed_no_esign_yet',
    '200 Created: proof fetched + signed, eSign link not issued yet (core-server: "KYC flow in progress")',
    ['unverified'],
    proofFetched([]),
  ),
  ok(
    'proof_failed_signed',
    '200 Created: DigiLocker fetch failed, signature provided (core-server calls retry_proof_details_fetch)',
    ['docs'],
    reviewed(['address', 'identity_proof'], { proof_details: proof('failed') }),
  ),
  ok(
    'proof_failed_needs_signature',
    '200 Created: DigiLocker fetch failed, signature needed (signature first, then retry)',
    ['docs'],
    reviewed(['address', 'identity_proof', 'signature'], { proof_details: proof('failed') }),
  ),
  ok(
    'awaiting_esign',
    '200 Awaiting eSign (core-server redirects to esign_url)',
    ['prod', 'docs'],
    proofFetched([], awaitingEsignOverrides),
  ),
  ok(
    'awaiting_submission',
    '200 Awaiting submission: eSign successful (KYC done for core-server)',
    ['docs', 'code'],
    proofFetched([], awaitingSubmissionOverrides),
  ),
  ok(
    'submitted',
    '200 Submitted to KRA (KYC done for core-server)',
    ['prod', 'docs'],
    proofFetched([], { ...awaitingSubmissionOverrides, status: 'submitted', submitted_at: NOW }),
  ),
  ok(
    'failed_ineligible_fresh',
    '200 Failed: ineligible_for_fresh_kyc (KYC_FAILED)',
    ['sandbox', 'docs'],
    failedAtReview('ineligible_for_fresh_kyc'),
    'PAN already KYC compliant.',
  ),
  ok(
    'failed_ineligible_modify',
    '200 Failed: ineligible_for_kyc_modification (KYC_FAILED)',
    ['sandbox', 'docs'],
    failedAtReview('ineligible_for_kyc_modification'),
    'PAN has no KYC to modify.',
  ),
  ok(
    'failed_pan_verification',
    '200 Failed: PAN verification failed (invalid PAN or name mismatch)',
    ['sandbox'],
    failedAtReview('PAN verification failed due to invalid or mismatching details'),
  ),
  ok(
    'failed_ongoing_form',
    '200 Failed: an ongoing KYC form already exists for this PAN',
    ['sandbox', 'docs'],
    failedAtReview('An ongoing KYC Form already exists for this PAN'),
  ),
  ok(
    'failed_something_went_wrong',
    '200 Failed: "Something went wrong" (after progress was made)',
    ['prod'],
    form({ status: 'failed', reason: 'Something went wrong', failed_at: NOW }),
    'The only rejection reason in prod fp_kyc (7 forms). Keeps whatever progress the form had.',
  ),
  ok(
    'failed_no_reason',
    '200 Failed with reason null (core-server falls back to "KYC could not be completed")',
    ['code'],
    failedAtReview(null),
  ),
  ok(
    'expired_before_proof',
    '200 Expired before DigiLocker (core-server: "This KYC has expired")',
    ['prod', 'docs'],
    reviewed(['address', 'identity_proof', 'signature'], { status: 'expired', expires_at: NOW }),
  ),
  ok(
    'expired_at_esign',
    '200 Expired while awaiting eSign',
    ['prod', 'docs'],
    proofFetched([], { ...awaitingEsignOverrides, status: 'expired', expires_at: NOW }),
  ),
  poaValidation('not_found', '400 KYC form not found (unknown id)', [missing('get.id', 'KYC form not found')], ['sandbox']),
  ...bodylessFailures,
];

const updatePresets: Preset[] = [
  ok(
    'updated',
    '200 Fields saved; only address, identity_proof, signature left',
    ['sandbox'],
    form({ requirements: needs('address', 'identity_proof', 'signature') }),
  ),
  ok(
    'updated_still_needs_geolocation',
    '200 Fields saved, geolocation still needed (core-server returns MISSING_REQUIRED_FIELDS geolocation)',
    ['prod'],
    form({ requirements: needs('address', 'identity_proof', 'signature', 'geolocation') }),
  ),
  ok(
    'updated_signature_already_provided',
    '200 Fields saved on a form that already has a signature',
    ['sandbox'],
    form({ signature_provided: true, requirements: needs('address', 'identity_proof') }),
  ),
  ok(
    'updated_fields_still_needed',
    '200 Saved but Cybrilla still lists every field (core-server returns MISSING_REQUIRED_FIELDS)',
    ['code'],
    form({ requirements: needs(...ALL_FIELDS) }),
  ),
  poaError(
    'invalid_json_payload',
    '400 Invalid JSON payload (core-server swallows it and reports the missing fields)',
    400,
    'Invalid JSON payload',
    ['prod', 'sandbox'],
  ),
  poaValidation(
    'father_name_required',
    '400 father_name must not be empty when not married',
    [missing('father_name', 'must not be empty when marital status is not married')],
    ['sandbox'],
  ),
  poaValidation(
    'invalid_income_slab',
    '400 income_slab not in the allowed list',
    [
      missing(
        'income_slab',
        'should be one of upto_1lakh, above_1lakh_upto_5lakh, above_5lakh_upto_10lakh, above_10lakh_upto_25lakh, above_25lakh_upto_1cr, above_1cr',
      ),
    ],
    ['sandbox'],
  ),
  poaValidation(
    'geolocation_outside_india',
    '400 Coordinates are outside India',
    [missing('geolocation', 'Coordinates are outside India')],
    ['sandbox'],
  ),
  noted(
    poaValidation(
      'invalid_gender',
      "400 Unsupported gender 'm'",
      [missing('gender', "Unsupported value 'm'. Supports one of [male, female, transgender] and its case sensitive")],
      ['sandbox'],
    ),
    'Seen on create; PATCH runs the same field validation.',
  ),
  {
    id: 'update_not_allowed',
    label: '400 Update is not allowed (form failed / expired / past created)',
    source: ['sandbox'],
    status: 400,
    body: { error: { errors: [{ message: 'Update is not allowed for KYC form' }], message: 'Validation failed. 1 error(s)', status: 400 } },
    note: 'The error item has no "field" key.',
  },
  poaError('not_found', '404 Kyc Form not found with id (missing or unknown id)', 404, 'Kyc Form not found with id', ['sandbox']),
  jwtGarbage,
  ...poaFailures,
];

const signaturePresets: Preset[] = [
  ok(
    'accepted',
    '200 Signature accepted (signature dropped from requirements; DigiLocker next)',
    ['sandbox'],
    form({ signature_provided: true, requirements: needs('address', 'identity_proof') }),
  ),
  ok(
    'accepted_still_needs_geolocation',
    '200 Signature accepted, geolocation still needed',
    ['code'],
    form({ signature_provided: true, requirements: needs('address', 'identity_proof', 'geolocation') }),
    'The prod requirements set [address, identity_proof, signature, geolocation] after a signature.',
  ),
  ok(
    'accepted_proof_already_fetched',
    '200 Signature accepted after DigiLocker: nothing left, eSign link not issued yet',
    ['unverified'],
    form({ signature_provided: true, requirements: needs() }),
  ),
  ok(
    'accepted_moves_to_awaiting_esign',
    '200 Signature accepted after DigiLocker: form moves to awaiting eSign',
    ['unverified'],
    form({ signature_provided: true, requirements: needs(), ...awaitingEsignOverrides }),
  ),
  poaValidation(
    'invalid_file_type',
    '400 Invalid file type (only PDF, JPG, JPEG, PNG)',
    [missing('post_signature.file', 'Invalid file type. Only PDF, JPG, JPEG, and PNG files are allowed.')],
    ['sandbox'],
  ),
  {
    id: 'file_part_missing',
    label: "400 Required part 'file' is not present (problem+json)",
    source: ['sandbox'],
    status: 400,
    headers: { 'content-type': 'application/problem+json' },
    body: {
      detail: "Required part 'file' is not present.",
      instance: '/api/conductor/poa/kyc_forms/{{params.id}}/signature',
      status: 400,
      title: 'Bad Request',
    },
    note: 'Spring problem+json, not the usual POA envelope.',
  },
  poaError('not_multipart', '400 Current request is not a multipart request', 400, 'Current request is not a multipart request', [
    'sandbox',
  ]),
  noted(
    poaValidation(
      'not_allowed_or_limit',
      '400 Signature not allowed for this form or limit reached (max 5)',
      [missing('post_signature.id', 'Signature not allowed for given KYC form or limit is reached (max 5 allowed)')],
      ['sandbox'],
    ),
    'Sandbox returns this for failed forms, unknown ids and a 6th upload. Stored-signature reuse swallows it; a user upload surfaces it.',
  ),
  ...bodylessFailures,
];

const retryPresets: Preset[] = [
  ok(
    'new_fetch_url',
    '200 New DigiLocker link issued (core-server redirects to it)',
    ['docs'],
    form({ proof_details: proof('pending'), identity: noProof, address: noProof }),
  ),
  ok(
    'still_failed',
    '200 Retry returned but proof still failed (core-server: "KYC flow in progress")',
    ['unverified'],
    form({ proof_details: proof('failed') }),
  ),
  noted(
    poaValidation(
      'pending_url_present',
      '400 Retry only allowed when proof_details.status = failed',
      [missing('post_id_doc.id', "A pending proof details fetch URL is present. You can retry only if 'proof_details.status = failed'")],
      ['sandbox'],
    ),
    'Sandbox returns this for pending proofs, failed forms and unknown ids alike.',
  ),
  { ...poaServerError, label: '500 internal server error (seen twice in prod; core-server surfaces a 500)' },
  jwtGarbage,
  ...poaFailures.filter((preset) => preset.id !== poaServerError.id),
];

const createKycForm: Endpoint = {
  id: 'poa.kyc_forms.create',
  flow: FLOW,
  partner: 'Cybrilla POA',
  method: 'POST',
  path: '/poa/kyc_forms',
  title: 'Create KYC form (fresh or modify)',
  caller: 'KYCService.createKycForm (kyc.service.ts:131) via createAndAwaitReview (kyc.service.ts:422)',
  trigger: 'POST /v1/wealth/kyc/initiation when no active form exists and readiness routes to fresh/modify KYC',
  reads,
  docs: DOCS,
  resource: { type: 'kyc_form', op: 'create' },
  defaultPreset: 'under_review',
  presets: createPresets,
  afterSuccess: ({ object }) => {
    if (!object || object.status !== 'under_review') return;
    const done = render(reviewed(fieldsNeeded(object)), { res: object, mock: publicUrl }) as PartnerObject;
    saveObject('kyc_form', done);
  },
};

const getKycForm: Endpoint = {
  id: 'poa.kyc_forms.get',
  flow: FLOW,
  partner: 'Cybrilla POA',
  method: 'GET',
  path: '/poa/kyc_forms/:id',
  title: 'Fetch KYC form',
  caller: 'KYCService.getKycForm (kyc.service.ts:142)',
  trigger:
    'Review poll after create (3 x 1.2 s), GET /v1/wealth/kyc/status, GET /v1/wealth/kyc/evaluation, KYC initiation resume, DigiLocker and eSign callbacks, KYC webhook handler',
  reads,
  docs: DOCS,
  resource: { type: 'kyc_form', op: 'get', idFrom: 'param' },
  defaultPreset: 'current_state',
  presets: getPresets,
};

const updateKycForm: Endpoint = {
  id: 'poa.kyc_forms.update',
  flow: FLOW,
  partner: 'Cybrilla POA',
  method: 'PATCH',
  path: '/poa/kyc_forms',
  title: 'Fill missing KYC form fields (id in body)',
  caller: 'KYCService.patchKycForm (kyc.service.ts:150) via patchMissingFormFields (kyc.service.ts:601); errors are swallowed',
  trigger: 'resolveNextStep when requirements.fields_needed has fields other than identity_proof / address / signature',
  reads,
  docs: DOCS,
  resource: { type: 'kyc_form', op: 'update', idFrom: 'body' },
  defaultPreset: 'updated',
  presets: updatePresets,
};

const uploadSignature: Endpoint = {
  id: 'poa.kyc_forms.signature',
  flow: FLOW,
  partner: 'Cybrilla POA',
  method: 'POST',
  path: '/poa/kyc_forms/:id/signature',
  title: 'Upload signature (multipart field "file")',
  caller: 'KYCService.postFormSignature (kyc.service.ts:173) via sendSignature (:809) and attachStoredSignature (:834)',
  trigger: 'POST /v1/wealth/kyc/signature, or automatically with the stored signature when signature_provided is false',
  reads,
  docs: DOCS,
  resource: { type: 'kyc_form', op: 'action', idFrom: 'param' },
  defaultPreset: 'accepted',
  presets: signaturePresets,
};

const retryProofFetch: Endpoint = {
  id: 'poa.kyc_forms.retry_proof',
  flow: FLOW,
  partner: 'Cybrilla POA',
  method: 'POST',
  path: '/poa/kyc_forms/:id/retry_proof_details_fetch',
  title: 'Retry DigiLocker proof fetch',
  caller: 'KYCService.retryProofDetailsFetch (kyc.service.ts:162) from resolveNextStep (:549)',
  trigger: 'resolveNextStep when proof_details.status is failed',
  reads,
  docs: DOCS,
  resource: { type: 'kyc_form', op: 'action', idFrom: 'param' },
  defaultPreset: 'new_fetch_url',
  presets: retryPresets,
};

export const kycFormsFlow: Flow = {
  name: FLOW,
  description: 'Cybrilla POA KYC forms: eligibility review, missing fields, signature, DigiLocker proof, eSign and submission.',
  resources: [
    {
      type: 'kyc_form',
      idPrefix: 'kycf_',
      sample: {
        object: 'kyc_form',
        id: 'kycf_ad715ad2c22046e8ac00ca1bc3262626',
        type: 'fresh',
        status: 'created',
        reason: null,
        pan: 'ABCPE1234F',
        name: 'Test User',
        date_of_birth: '1990-01-01',
        email_address: 'user@example.com',
        phone_number: { isd: '+91', number: '9999999999' },
        proof_details: {
          fetch_url: 'http://localhost:8090/mock-pages/digilocker/kycf_ad715ad2c22046e8ac00ca1bc3262626',
          status: 'pending',
        },
        proof_details_callback_url: 'http://localhost:8080/api/v1/wealth/kyc/identity/callback?kycId=kyc_mock',
        esign_callback_url: 'http://localhost:8080/api/v1/wealth/kyc/esign/callback?kycId=kyc_mock',
        identity: { proof_type: null },
        address: { proof_type: null },
        requirements: { fields_needed: ['address', 'identity_proof', 'signature'] },
        signature_provided: false,
        gender: 'male',
        marital_status: 'unmarried',
        father_name: 'Test Father',
        spouse_name: null,
        occupation_type: 'private_sector_service',
        aadhaar_number: '1234',
        citizenship_countries: ['in'],
        nationality_country: 'in',
        country_of_birth: 'in',
        place_of_birth: 'in',
        income_slab: 'above_1lakh_upto_5lakh',
        pep_details: 'no_exposure',
        tax_residency_other_than_india: false,
        non_indian_tax_residency_1: null,
        non_indian_tax_residency_2: null,
        non_indian_tax_residency_3: null,
        residential_status: 'resident',
        geolocation: { latitude: 12.9716, longitude: 77.5946 },
        esign_details: { esign_url: null, status: null },
        review_completed_at: '2026-10-13T11:19:17+0530',
        created_at: '2026-10-13T11:19:16+0530',
        updated_at: '2026-10-13T11:19:17+0530',
        awaiting_esign_at: null,
        awaiting_submission_at: null,
        submitted_at: null,
        failed_at: null,
        expires_at: '2026-10-20T11:19:17+0530',
      },
    },
    {
      type: 'kyc_request',
      idPrefix: 'kycr_',
      sample: {
        id: 'kycr_d214630d8909c06cda3f86fb338dd9a9',
        kra: null,
        otp: null,
        pan: 'ABCPE1234F',
        name: 'Test User',
        type: 'fresh',
        email: 'user@example.com',
        photo: null,
        gender: 'female',
        mobile: { isd: '+91', number: '9999999999' },
        status: 'successful',
        address: { proof: 'iddoc_4800ff7e24a0a990464c4f7eaed6e49d', proof_type: 'aadhaar' },
        partner: 'blinkmoney',
        bucket_id: null,
        ipv_video: null,
        signature: 'file_10487ce8b573adefaeb181714d7f6a69',
        created_at: '2026-09-26T00:53:01.897+0530',
        expires_at: '2026-10-03T00:53:01.890+0530',
        updated_at: '2026-09-26T01:01:39.146+0530',
        father_name: 'Test User',
        geolocation: { latitude: 12.9716, longitude: 77.5946 },
        income_slab: 'above_1lakh_upto_5lakh',
        mother_name: null,
        pep_details: 'not_applicable',
        rejected_at: null,
        spouse_name: null,
        bank_account: null,
        redirect_url: null,
        requirements: { fields_needed: [] },
        submitted_at: '2026-09-26T00:59:36.769+0530',
        verification: { status: 'successful', details: null, details_verbose: null },
        date_of_birth: '1990-01-01',
        successful_at: '2026-09-26T01:01:39.146+0530',
        aadhaar_number: '1234',
        identity_proof: 'iddoc_4800ff7e24a0a990464c4f7eaed6e49d',
        marital_status: 'unmarried',
        place_of_birth: 'City',
        occupation_type: 'private_sector',
        country_of_birth: 'in',
        esign_required_at: '2026-09-26T00:57:40.724+0530',
        residential_status: 'resident_individual',
        nationality_country: 'in',
        citizenship_countries: ['in'],
        non_indian_tax_residency_1: null,
        non_indian_tax_residency_2: null,
        non_indian_tax_residency_3: null,
        tax_residency_other_than_india: false,
      },
    },
  ],
  endpoints: [createKycForm, getKycForm, updateKycForm, uploadSignature, retryProofFetch],
};
