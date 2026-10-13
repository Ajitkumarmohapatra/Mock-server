import { getObject, saveObject } from '../engine/store.ts';
import { v2Error, v2Failures } from './common.ts';
import type { Endpoint, Flow, Preset, Source } from './types.ts';

const FLOW = 'Onboarding';
const DOCS = 'https://fintechprimitives.com/docs/api/';
const SERVICE = 'onboarding.service.ts';
const OTHER_PROFILE = 'invp_7c1d0e2f3a4b45c6d7e8f9a0b1c2d3e4';

const START_ONBOARDING =
  'handleStartOnboarding (events USER_PAN_VERIFIED, WEALTH_KYC_SUCCESSFUL, WEALTH_KYC_SUBMITTED; POST /v1/wealth/admin/users/:userId/onboarding/initiate)';
const RETHROWN = 'core-server rethrows 400/422 with error.message to the app as HttpException {statusCode, message, code, errors}.';
const SWALLOWED = 'Any error makes core-server log a warning and fall through to create.';

// ---------------------------------------------------------------------------
// Response helpers
// ---------------------------------------------------------------------------

function ok(id: string, label: string, source: Source[], body: unknown, note?: string): Preset {
  return { id, label, source, status: 200, body, note };
}

function fail(id: string, label: string, status: number, message: string, source: Source[], note?: string, code: string | null = null): Preset {
  return { ...v2Error(id, label, status, message, source, { code }), note };
}

/**
 * FP v2 field validation: docs give {"error":{"status":400,"code":null,"message","errors":[{field,message}]}}.
 * The top-level wording mirrors Cybrilla POA ("Validation failed. N error(s)"); FP's exact text is not observed.
 */
function invalid(id: string, label: string, errors: Array<[string, string]>, source: Source[], note?: string): Preset {
  const list = errors.map(([field, message]) => ({ field, message }));
  return { ...v2Error(id, label, 400, `Validation failed. ${list.length} error(s)`, source, { errors: list }), note };
}

function unprocessable(id: string, label: string, code: string, message: string, errors: Array<[string, string]> | null, source: Source[], note?: string): Preset {
  const list = errors ? errors.map(([field, msg]) => ({ field, message: msg })) : null;
  return { ...v2Error(id, label, 422, message, source, { code, errors: list }), note };
}

function notFound(noun: string): Preset {
  return fail(
    'not_found',
    `404 ${noun[0].toUpperCase()}${noun.slice(1)} not found`,
    404,
    `No ${noun} found with given input`,
    ['unverified'],
    'Shape and wording follow FP prod 404s ("No order found with given input", "No pinCode found with given input").',
    'RESOURCE_NOT_FOUND',
  );
}

const profileNotFound = fail(
  'profile_not_found',
  '404 Investor profile in "profile" not found',
  404,
  'No investor profile found with given input',
  ['unverified'],
  'Wording follows FP prod 404s; exact text for a bad profile id not observed.',
  'RESOURCE_NOT_FOUND',
);

const jsonParseError = fail('json_parse_error', '400 JSON parse error', 400, 'JSON parse error', ['docs']);

const list = (data: unknown) => ({ object: 'list', data });

/** Renders every stored object of the list with `overrides` applied. */
const eachStored = (overrides: Record<string, unknown>) => list({ $each: '{{list}}', as: { '...': '{{item}}', ...overrides } });

function storedAndEmpty(noun: string, extraNote: string): Preset[] {
  return [
    ok('stored', `200 ${noun}s the mock holds for this filter (empty on a fresh run)`, ['docs', 'code'], list('{{list}}'), extraNote),
    ok('empty', `200 Empty list: core-server creates a new ${noun.toLowerCase()}`, ['docs', 'code'], list([])),
  ];
}

// ---------------------------------------------------------------------------
// AMFI investor detail validations (FP docs, "Investor Details Validation").
// FP documents these for mf_investment_accounts create/update; wording is ours.
// ---------------------------------------------------------------------------

function mobileRules(field: string, source: Source[], note?: string): Preset[] {
  return [
    invalid('mobile_not_10_digits', '400 Mobile number is not 10 digits (ISD 91)', [[field, 'Mobile number should be of 10 digits for isd code 91']], source, note),
    invalid('mobile_starts_0_to_5', '400 Mobile number starts with 0-5', [[field, 'Mobile number should not start with 0, 1, 2, 3, 4 or 5']], source, note),
    invalid('mobile_same_digits', '400 Mobile number has all digits the same (e.g. 7777777777)', [[field, 'All the digits in a mobile number should not be the same']], source, note),
  ];
}

function emailRules(field: string, source: Source[], note?: string): Preset[] {
  return [
    invalid('email_not_valid', '400 Email is not a valid address (e.g. "notprovided", "noemail")', [[field, 'A valid email address is required']], source, note),
    invalid('email_multiple_at', "400 Email has more than one '@'", [[field, "Email address must contain exactly one '@' symbol"]], source, note),
    invalid('email_trailing_dot', '400 Email ends with a dot', [[field, 'Email address must not end with a dot']], source, note),
    invalid(
      'email_tld_not_whitelisted',
      '400 Email top level domain not whitelisted (.com .in .org .co .net .edu .me .uk)',
      [[field, 'Email address has an invalid top level domain. Allowed domains are .com, .in, .org, .co, .net, .edu, .me, .uk']],
      source,
      note,
    ),
  ];
}

function nameRule(id: string, label: string, field: string, source: Source[], note?: string): Preset {
  return invalid(id, label, [[field, 'Name must not contain special characters or numbers']], source, note);
}

// ---------------------------------------------------------------------------
// Resource samples (shapes from FP docs + prod bank_account response; fake ids/PII)
// ---------------------------------------------------------------------------

const PROFILE_SAMPLE: Record<string, unknown> = {
  object: 'investor_profile',
  id: 'invp_2b8f4c1e9a7d4e60b3c5d7f9a1e3c5b7',
  type: 'individual',
  tax_status: 'resident_individual',
  name: 'Test User',
  date_of_birth: '1990-01-01',
  gender: 'male',
  occupation: 'private_sector_service',
  pan: 'ABCPE1234F',
  guardian_name: null,
  guardian_date_of_birth: null,
  guardian_pan: null,
  signature: null,
  country_of_birth: 'IN',
  place_of_birth: 'IN',
  first_tax_residency: { country: 'IN', taxid_type: 'pan', taxid_number: 'ABCPE1234F', applicable_from: null, applicable_to: null },
  second_tax_residency: null,
  third_tax_residency: null,
  fourth_tax_residency: null,
  nationality_country: 'IN',
  source_of_wealth: 'salary',
  income_slab: 'above_1lakh_upto_5lakh',
  pep_details: 'not_applicable',
  employer: null,
  ip_address: null,
  created_at: '2026-10-13T10:32:34+05:30',
};

const PHONE_SAMPLE: Record<string, unknown> = {
  object: 'phone_number',
  id: 'phone_6e1f3a5c7b9d4f20a2c4e6081b3d5f7a',
  profile: 'invp_2b8f4c1e9a7d4e60b3c5d7f9a1e3c5b7',
  isd: '+91',
  number: '9999999999',
  belongs_to: 'self',
  created_at: '2026-10-13T10:32:35+05:30',
};

const EMAIL_SAMPLE: Record<string, unknown> = {
  object: 'email_address',
  id: 'email_3a5c7e9f1b2d4f6081a3c5e7f9b1d3f5',
  profile: 'invp_2b8f4c1e9a7d4e60b3c5d7f9a1e3c5b7',
  email: 'user@example.com',
  belongs_to: 'self',
  created_at: '2026-10-13T10:32:36+05:30',
};

const ADDRESS_SAMPLE: Record<string, unknown> = {
  object: 'address',
  id: 'addr_9c1e3f5a7b2d4c6e8f0a1b3c5d7e9f1a',
  profile: 'invp_2b8f4c1e9a7d4e60b3c5d7f9a1e3c5b7',
  line1: 'Line 1',
  line2: null,
  line3: null,
  city: 'Bangalore',
  state: 'Karnataka',
  postal_code: '560001',
  country: 'IN',
  nature: 'residential',
  created_at: '2026-10-13T10:32:37+05:30',
};

/** Key order and values as in the prod POST /v2/bank_accounts response; account number and branch are fake. */
const BANK_SAMPLE: Record<string, unknown> = {
  object: 'bank_account',
  account_number: '50100012347264',
  bank_name: 'HDFC BANK',
  branch_address: '3THE MALLCHHOTI BARADARI',
  branch_city: 'PATIALA',
  branch_contact_number: '9999999999',
  branch_district: 'PATIALA',
  branch_name: 'THE MALL CHHOTI BARADARI',
  branch_state: 'PUNJAB',
  cancelled_cheque: null,
  created_at: '2026-10-13T10:32:34+05:30',
  id: 'bac_5d7f9b1c3e4a46f8a0c2e4b6d8f0a2c4',
  ifsc_code: 'HDFC0001330',
  old_id: 7580,
  primary_account_holder_name: 'Test User',
  profile: 'invp_2b8f4c1e9a7d4e60b3c5d7f9a1e3c5b7',
  sole_proprietorship: null,
  type: 'savings',
};

const EMPTY_FOLIO_DEFAULTS: Record<string, unknown> = {
  communication_email_address: null,
  communication_mobile_number: null,
  communication_address: null,
  overseas_communication_address: null,
  payout_bank_account: null,
  nominee1: null,
  nominee1_allocation_percentage: null,
  nominee2: null,
  nominee2_allocation_percentage: null,
  nominee3: null,
  nominee3_allocation_percentage: null,
  demat_account: null,
  nominee1_identity_proof_type: null,
  nominee1_guardian_identity_proof_type: null,
  nominee2_identity_proof_type: null,
  nominee2_guardian_identity_proof_type: null,
  nominee3_identity_proof_type: null,
  nominee3_guardian_identity_proof_type: null,
  nominations_info_visibility: null,
};

const MFIA_SAMPLE: Record<string, unknown> = {
  object: 'mf_investment_account',
  id: 'mfia_8a0c2e4f6b1d43f5a7c9e1b3d5f7a9c1',
  old_id: 8564,
  primary_investor_pan: 'ABCPE1234F',
  second_investor_pan: null,
  third_investor_pan: null,
  primary_investor_old_id: null,
  second_investor_old_id: null,
  third_investor_old_id: null,
  primary_investor: 'invp_2b8f4c1e9a7d4e60b3c5d7f9a1e3c5b7',
  second_investor: null,
  third_investor: null,
  holding_pattern: 'single',
  folio_defaults: { ...EMPTY_FOLIO_DEFAULTS },
  created_at: '2026-10-13T10:32:34+05:30',
};

const RELATED_PARTY_SAMPLE: Record<string, unknown> = {
  object: 'related_party',
  id: 'relp_4f6a8c0e2b3d45f7a9c1e3b5d7f9a1c3',
  profile: 'invp_2b8f4c1e9a7d4e60b3c5d7f9a1e3c5b7',
  name: 'Test Nominee',
  relationship: 'spouse',
  date_of_birth: '1990-01-01',
  pan: null,
  guardian_name: null,
  guardian_pan: null,
  created_at: '2026-10-13T10:32:41+05:30',
  aadhaar_number: null,
  passport_number: null,
  driving_licence_number: null,
  email_address: null,
  phone_number: null,
  address: null,
  guardian_aadhaar_number: null,
  guardian_passport_number: null,
  guardian_driving_licence_number: null,
  guardian_email_address: null,
  guardian_phone_number: null,
  guardian_address: null,
};

// ---------------------------------------------------------------------------
// Investor profiles
// ---------------------------------------------------------------------------

const profileFromQuery = (id: string, overrides: Record<string, unknown> = {}) => ({
  ...PROFILE_SAMPLE,
  id,
  pan: '{{query.pan}}',
  first_tax_residency: { country: 'IN', taxid_type: 'pan', taxid_number: '{{query.pan}}', applicable_from: null, applicable_to: null },
  ...overrides,
});

const listProfiles: Endpoint = {
  id: 'fp.investor_profiles.list',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/investor_profiles',
  title: 'Find investor profile by PAN',
  caller: `OnboardingService.findInvestorProfileIdByPan (${SERVICE}:1680)`,
  trigger: `${START_ONBOARDING} -> ensureInvestorProfile, when fp_investor has no investorProfileId`,
  reads: ['data[0].id'],
  docs: `${DOCS}#list-all-investor-profiles`,
  resource: { type: 'investor_profile', op: 'list', filters: { pan: 'pan' } },
  defaultPreset: 'stored',
  presets: [
    ...storedAndEmpty('Investor profile', 'A hit makes core-server adopt data[0].id instead of creating a profile.'),
    ok(
      'existing_profile',
      '200 FP already has a profile for this PAN: core-server adopts it (no create)',
      ['docs', 'code'],
      list([profileFromQuery('invp_1a3c5e7f9b0d42e4a6c8e0b2d4f6a8c0')]),
      'Adoption path for users onboarded before. Later GETs of this id render the sample profile.',
    ),
    ok(
      'multiple_profiles',
      '200 Two profiles share this PAN: core-server takes the first',
      ['docs', 'code'],
      list([profileFromQuery('invp_1a3c5e7f9b0d42e4a6c8e0b2d4f6a8c0'), profileFromQuery('invp_0f2e4d6c8b1a43e5c7a9f1e3d5b7c9a1', { created_at: '2025-04-02T09:15:11+05:30' })]),
    ),
    ok(
      'existing_profile_incomplete',
      '200 Existing profile for this PAN with gender/occupation/income/source of wealth null',
      ['docs', 'code'],
      list([profileFromQuery('invp_1a3c5e7f9b0d42e4a6c8e0b2d4f6a8c0', { gender: null, occupation: null, income_slab: null, source_of_wealth: null })]),
      'core-server reads only the id here; pick the GET profile "demographics_missing" preset to drive the backfill PATCH.',
    ),
    fail('pan_or_type_required', '400 Either pan or type must be given', 400, 'Either pan or type should be given as an input', ['docs', 'unverified'], `Docs rule; core-server always sends pan. ${SWALLOWED}`),
    ...v2Failures,
  ],
};

const createProfile: Endpoint = {
  id: 'fp.investor_profiles.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/investor_profiles',
  title: 'Create investor profile',
  caller: `OnboardingService.createInvestorProfile (${SERVICE}:1127), payload from ensureInvestorProfile (${SERVICE}:2019)`,
  trigger: `${START_ONBOARDING}, when the PAN lookup finds nothing`,
  reads: ['id'],
  docs: `${DOCS}#create-an-investor-profile`,
  resource: { type: 'investor_profile', op: 'create' },
  defaultPreset: 'ok',
  presets: [
    ok(
      'ok',
      '200 Profile created (optional fields null when core-server omits them)',
      ['prod', 'docs'],
      {
        '...': '{{res}}',
        gender: '{{req.gender}}',
        occupation: '{{req.occupation}}',
        income_slab: '{{req.income_slab}}',
        source_of_wealth: '{{req.source_of_wealth}}',
        ip_address: '{{req.ip_address}}',
        first_tax_residency: { country: 'IN', taxid_type: 'pan', taxid_number: '{{res.pan}}', applicable_from: null, applicable_to: null },
      },
      'Request shape seen 469 times in prod; response shape from docs. use_default_tax_residences=true makes FP set first_tax_residency to IN/pan/<pan>.',
    ),
    nameRule('name_special_characters', '400 name has special characters or numbers', 'name', ['docs', 'unverified'], 'Error aborts handleStartOnboarding (nothing else is provisioned).'),
    invalid('name_too_long', '400 name longer than 70 characters', [['name', 'Max character length is 70']], ['docs', 'unverified']),
    invalid(
      'date_of_birth_invalid',
      '400 date_of_birth not in yyyy-mm-dd (core-server sends "" when the user has no DOB)',
      [['date_of_birth', 'date_of_birth should be in yyyy-mm-dd format']],
      ['docs', 'code', 'unverified'],
    ),
    invalid('pan_fourth_char_not_p', '400 pan 4th character is not P (individual)', [['pan', '4th character of pan should be P for individual investors']], ['docs', 'unverified']),
    invalid('gender_invalid', '400 gender not one of male/female/transgender', [['gender', 'Allowed values are male, female, transgender']], ['docs', 'code', 'unverified'], 'core-server sends user.gender unmapped.'),
    invalid(
      'occupation_invalid',
      '400 occupation not an allowed value',
      [
        [
          'occupation',
          'Allowed values are business, professional, retired, house_wife, student, public_sector_service, private_sector_service, government_service, others, agriculture, doctor, forex_dealer, service',
        ],
      ],
      ['docs', 'unverified'],
    ),
    invalid(
      'income_slab_invalid',
      '400 income_slab not an allowed value',
      [['income_slab', 'Allowed values are upto_1lakh, above_1lakh_upto_5lakh, above_5lakh_upto_10lakh, above_10lakh_upto_25lakh, above_25lakh_upto_1cr, above_1cr']],
      ['docs', 'unverified'],
    ),
    invalid(
      'source_of_wealth_invalid',
      '400 source_of_wealth not an allowed value',
      [['source_of_wealth', 'Allowed values are salary, business, gift, ancestral_property, rental_income, prize_money, royalty, others']],
      ['docs', 'code', 'unverified'],
      'core-server sends user.sourceOfWealth unmapped.',
    ),
    invalid(
      'place_of_birth_same_as_country',
      '400 place_of_birth must differ from country_of_birth (core-server sends IN / IN)',
      [['place_of_birth', 'place_of_birth should be different from country_of_birth']],
      ['docs', 'unverified'],
      'Documented rule that core-server breaks on every create; prod accepts it today.',
    ),
    invalid(
      'taxid_type_invalid',
      "400 first_tax_residency.taxid_type 'PAN' not an allowed value (enum is lower case)",
      [['first_tax_residency.taxid_type', 'Allowed values are passport, election_id, pan, id_card, driving_license, aadhaar_letter, nrega_job_card, others, not_categorized, tin']],
      ['docs', 'unverified'],
      'core-server sends upper-case PAN; prod accepts it today.',
    ),
    fail('pan_already_exists', '400 An investor profile with this PAN already exists', 400, 'Investor profile with the given pan already exists', ['unverified'], 'Not documented; core-server looks the PAN up first to avoid it.'),
    jsonParseError,
    ...v2Failures,
  ],
};

const getProfile: Endpoint = {
  id: 'fp.investor_profiles.get',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/investor_profiles/:id',
  title: 'Fetch investor profile',
  caller: `OnboardingService.getInvestorProfile (${SERVICE}:2495) from syncInvestorProfileFromUser (${SERVICE}:2623)`,
  trigger: 'End of handleStartOnboarding; USER_PROFILE_UPDATED (gender, DOB, occupation, income, source of wealth...)',
  reads: ['gender', 'date_of_birth', 'occupation', 'income_slab', 'source_of_wealth'],
  docs: `${DOCS}#fetch-an-investor-profile`,
  resource: { type: 'investor_profile', op: 'get', idFrom: 'param' },
  defaultPreset: 'complete',
  presets: [
    ok('complete', '200 Profile with every demographic field set (no backfill PATCH)', ['docs'], { '...': '{{res}}' }),
    ok(
      'demographics_missing',
      '200 gender, DOB, occupation, income and source of wealth null: core-server PATCHes all it knows',
      ['code'],
      { '...': '{{res}}', gender: null, date_of_birth: null, occupation: null, income_slab: null, source_of_wealth: null },
    ),
    ok(
      'income_wealth_occupation_missing',
      '200 occupation, income_slab, source_of_wealth null (common prod backfill)',
      ['prod', 'code'],
      { '...': '{{res}}', occupation: null, income_slab: null, source_of_wealth: null },
      'Matches the most common prod PATCH body {id, occupation, income_slab, source_of_wealth}.',
    ),
    ok('income_missing', '200 Only income_slab null', ['prod', 'code'], { '...': '{{res}}', income_slab: null }),
    ok('gender_missing', '200 Only gender null', ['prod', 'code'], { '...': '{{res}}', gender: null }),
    ok('date_of_birth_missing', '200 Only date_of_birth null', ['code'], { '...': '{{res}}', date_of_birth: null }),
    ok('nri_profile', '200 Profile with tax_status nri', ['docs'], { '...': '{{res}}', tax_status: 'nri' }, 'core-server does not read tax_status; checks nothing breaks.'),
    notFound('investor profile'),
    ...v2Failures,
  ],
};

const updateProfile: Endpoint = {
  id: 'fp.investor_profiles.update',
  flow: FLOW,
  partner: 'FP',
  method: 'PATCH',
  path: '/v2/investor_profiles',
  title: 'Backfill null investor profile fields',
  caller: `OnboardingService.updateInvestorProfile (${SERVICE}:1156)`,
  trigger: 'syncInvestorProfileFromUser, only when FP has nulls the user has filled',
  reads: [],
  docs: `${DOCS}#modify-an-investor-profile`,
  resource: { type: 'investor_profile', op: 'update', idFrom: 'body' },
  defaultPreset: 'ok',
  presets: [
    ok('ok', '200 Profile updated (core-server ignores the body)', ['prod', 'docs'], { '...': '{{res}}' }, 'PATCH request seen 160 times in prod.'),
    invalid('gender_invalid', '400 gender not one of male/female/transgender', [['gender', 'Allowed values are male, female, transgender']], ['docs', 'code', 'unverified'], 'Error is wrapped and swallowed by syncInvestorProfileFromUser.'),
    invalid(
      'occupation_invalid',
      '400 occupation not an allowed value',
      [
        [
          'occupation',
          'Allowed values are business, professional, retired, house_wife, student, public_sector_service, private_sector_service, government_service, others, agriculture, doctor, forex_dealer, service',
        ],
      ],
      ['docs', 'unverified'],
    ),
    invalid(
      'income_slab_invalid',
      '400 income_slab not an allowed value',
      [['income_slab', 'Allowed values are upto_1lakh, above_1lakh_upto_5lakh, above_5lakh_upto_10lakh, above_10lakh_upto_25lakh, above_25lakh_upto_1cr, above_1cr']],
      ['docs', 'unverified'],
    ),
    invalid(
      'source_of_wealth_invalid',
      '400 source_of_wealth not an allowed value',
      [['source_of_wealth', 'Allowed values are salary, business, gift, ancestral_property, rental_income, prize_money, royalty, others']],
      ['docs', 'code', 'unverified'],
    ),
    invalid('date_of_birth_immutable', '400 date_of_birth cannot be modified once set', [['date_of_birth', 'date_of_birth once set cannot be modified']], ['docs', 'unverified']),
    notFound('investor profile'),
    jsonParseError,
    ...v2Failures,
  ],
};

// ---------------------------------------------------------------------------
// Phone numbers, email addresses, addresses
// ---------------------------------------------------------------------------

const listPhones: Endpoint = {
  id: 'fp.phone_numbers.list',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/phone_numbers',
  title: 'List phone numbers of a profile',
  caller: `OnboardingService.findMobileNumberIdByValue (${SERVICE}:1751)`,
  trigger: `${START_ONBOARDING} -> ensureMobileNumber, when fp_investor has no mobileNumberId`,
  reads: ['data[].id', 'data[].isd', 'data[].number'],
  docs: `${DOCS}#list-all-phone-numbers`,
  resource: { type: 'phone_number', op: 'list', filters: { profile: 'profile' } },
  defaultPreset: 'stored',
  presets: [
    ...storedAndEmpty('Phone number', 'Matched on digits of isd + number; a hit is reused and PATCHed into the investment account.'),
    ok(
      'other_number_only',
      '200 Profile only has a different number: no match, core-server creates',
      ['docs', 'code'],
      list([{ ...PHONE_SAMPLE, profile: '{{query.profile}}', number: '9876543210' }]),
    ),
    ok('isd_without_plus', "200 Stored numbers returned with isd '91': still matches (digits-only compare)", ['docs', 'code'], eachStored({ isd: '91' }), 'FP docs show isd without "+".'),
    ...v2Failures.map((preset) => ({ ...preset, note: preset.note ?? SWALLOWED })),
  ],
};

const createPhone: Endpoint = {
  id: 'fp.phone_numbers.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/phone_numbers',
  title: 'Create phone number',
  caller: `OnboardingService.createMobile (${SERVICE}:1220)`,
  trigger: `${START_ONBOARDING} -> ensureMobileNumber, when the lookup finds no match`,
  reads: ['id'],
  docs: `${DOCS}#create-a-phone-number`,
  resource: { type: 'phone_number', op: 'create' },
  defaultPreset: 'ok',
  presets: [
    ok('ok', '200 Phone number created (belongs_to null, not sent)', ['prod', 'docs'], { '...': '{{res}}', belongs_to: '{{req.belongs_to}}' }, 'Request {profile, isd "+91", number} seen 470 times in prod.'),
    ok('ok_isd_normalised', "200 Created, FP returns isd as '91'", ['docs'], { '...': '{{res}}', isd: '91', belongs_to: '{{req.belongs_to}}' }),
    invalid('number_invalid_characters', '400 number has characters other than digits and -', [['number', 'Only integers and - are allowed']], ['docs', 'unverified'], 'Errors here are swallowed (safeEnsureMobile); onboarding continues without a mobile.'),
    invalid('number_length', '400 number not 7-20 characters', [['number', 'Min and Max character length is 7 and 20']], ['docs', 'unverified']),
    invalid('isd_invalid', '400 isd longer than 4 characters or not numeric', [['isd', "Only integers are allowed, also + can be added at the start. Max character length is 4 including +"]], ['docs', 'unverified']),
    ...mobileRules('number', ['docs', 'unverified'], 'FP documents the AMFI rules for investment accounts; whether phone create enforces them is unverified.'),
    profileNotFound,
    jsonParseError,
    ...v2Failures,
  ],
};

const listEmails: Endpoint = {
  id: 'fp.email_addresses.list',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/email_addresses',
  title: 'List email addresses of a profile',
  caller: `OnboardingService.findEmailAddressIdByValue (${SERVICE}:1726)`,
  trigger: 'ensureEmailAddress (verified email during onboarding); ONBOARDING_EMAIL_VERIFIED / USER_PROFILE_UPDATED email -> syncEmailFromUser',
  reads: ['data[].id', 'data[].email'],
  docs: `${DOCS}#list-all-email-addresses`,
  resource: { type: 'email_address', op: 'list', filters: { profile: 'profile' } },
  defaultPreset: 'stored',
  presets: [
    ...storedAndEmpty('Email address', 'Matched case-insensitively on email; a hit is reused.'),
    ok(
      'other_email_only',
      '200 Profile only has a different email: no match, core-server creates',
      ['docs', 'code'],
      list([{ ...EMAIL_SAMPLE, profile: '{{query.profile}}', email: 'old.address@example.com' }]),
    ),
    ok('belongs_to_null', '200 Stored emails with belongs_to null', ['docs'], eachStored({ belongs_to: null })),
    ...v2Failures.map((preset) => ({ ...preset, note: preset.note ?? SWALLOWED })),
  ],
};

const createEmail: Endpoint = {
  id: 'fp.email_addresses.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/email_addresses',
  title: 'Create email address',
  caller: `OnboardingService.createEmailAddress (${SERVICE}:1247)`,
  trigger: 'ensureEmailAddress / syncEmailFromUser, when the lookup finds no match',
  reads: ['id'],
  docs: `${DOCS}#create-an-email-address`,
  resource: { type: 'email_address', op: 'create' },
  defaultPreset: 'ok',
  presets: [
    ok('ok', '200 Email address created (belongs_to self)', ['prod', 'docs'], { '...': '{{res}}', belongs_to: '{{req.belongs_to}}' }, 'Request {profile, email, belongs_to "self"} seen 507 times in prod.'),
    ...emailRules('email', ['docs', 'unverified'], 'FP documents these AMFI email rules for investment accounts; enforcement on email create is unverified. Error is swallowed; onboarding continues.'),
    invalid('belongs_to_invalid', '400 belongs_to not an allowed value', [['belongs_to', 'Allowed values are self, spouse, dependent_children, dependent_siblings, dependent_parents, guardian, pms, custodian, poa']], ['docs', 'unverified']),
    profileNotFound,
    jsonParseError,
    ...v2Failures,
  ],
};

const listAddresses: Endpoint = {
  id: 'fp.addresses.list',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/addresses',
  title: 'List addresses of a profile',
  caller: `OnboardingService.findAddressIdByValue (${SERVICE}:1779)`,
  trigger: 'ensureAddress (needs addressLine1 + pincode); USER_PROFILE_UPDATED address fields -> syncAddressFromUser',
  reads: ['data[].id', 'data[].line1', 'data[].postal_code'],
  docs: `${DOCS}#list-all-addresses`,
  resource: { type: 'address', op: 'list', filters: { profile: 'profile' } },
  defaultPreset: 'stored',
  presets: [
    ...storedAndEmpty('Address', 'Matched on line1 (case-insensitive) + postal_code; a hit is reused.'),
    ok(
      'other_address_only',
      '200 Profile only has a different address: no match, core-server creates',
      ['docs', 'code'],
      list([{ ...ADDRESS_SAMPLE, profile: '{{query.profile}}', line1: 'Old address line', postal_code: '110001', city: 'New Delhi', state: 'Delhi' }]),
    ),
    ok('postal_code_differs', '200 Stored addresses with a different postal_code: no match, new address created', ['code'], eachStored({ postal_code: '560002' })),
    ...v2Failures.map((preset) => ({ ...preset, note: preset.note ?? SWALLOWED })),
  ],
};

const createAddress: Endpoint = {
  id: 'fp.addresses.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/addresses',
  title: 'Create address',
  caller: `OnboardingService.createAddress (${SERVICE}:1187)`,
  trigger: 'ensureAddress (1 s delay before the call) / syncAddressFromUser, when the lookup finds no match',
  reads: ['id'],
  docs: `${DOCS}#create-an-address`,
  resource: { type: 'address', op: 'create' },
  defaultPreset: 'ok',
  presets: [
    ok('ok', '200 Address created', ['prod', 'docs'], { '...': '{{res}}' }, 'Request {profile, line1, city, state, postal_code, country IN, nature residential} seen 398 times in prod.'),
    ok(
      'ok_city_state_from_pincode',
      '200 Created; FP replaced city/state with its pincode master values',
      ['docs'],
      { '...': '{{res}}', city: 'BANGALORE', state: 'KARNATAKA' },
      'Docs: for country IN, city and state are auto-populated from postal_code.',
    ),
    {
      id: 'pincode_not_found',
      label: '404 No pinCode found with given input',
      source: ['prod'],
      status: 404,
      body: { error: { code: 'RESOURCE_NOT_FOUND', errors: null, message: 'No pinCode found with given input', status: 404 } },
      note: 'Seen in prod logs. ensureAddress swallows it and onboarding continues without an address.',
    },
    invalid('line1_missing', '400 line1 is mandatory', [['line1', 'must not be blank']], ['docs', 'unverified']),
    invalid('line1_too_long', '400 line1 too long', [['line1', 'Max character length is 110']], ['unverified'], 'core-server trims line1 to 110 characters.'),
    invalid('postal_code_invalid', '400 postal_code not a valid pincode', [['postal_code', 'not a valid postal code']], ['unverified']),
    invalid('nature_invalid', '400 nature not an allowed value', [['nature', 'Allowed values are residential, business_location']], ['docs', 'unverified']),
    profileNotFound,
    jsonParseError,
    ...v2Failures,
  ],
};

// ---------------------------------------------------------------------------
// Bank accounts
// ---------------------------------------------------------------------------

const BANK_TRIGGER =
  'safeEnsureBankAccount in handleStartOnboarding (bank VERIFIED at pre-verification), triggerFpBankAccountCreation after bank verification, MandateService before a mandate';

const listBanks: Endpoint = {
  id: 'fp.bank_accounts.list',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/bank_accounts',
  title: 'List bank accounts of a profile',
  caller: 'BankService.findFpBankAccountOnProfile (bank.service.ts:40)',
  trigger: BANK_TRIGGER,
  reads: ['data[].id', 'data[].old_id', 'data[].profile', 'data[].account_number', 'data[].ifsc_code'],
  docs: `${DOCS}#list-all-bank-accounts`,
  resource: { type: 'bank_account', op: 'list', filters: { profile: 'profile' } },
  defaultPreset: 'stored',
  presets: [
    ...storedAndEmpty('Bank account', 'Matched on profile + account_number + IFSC (upper-cased); a hit is adopted with its old_id.'),
    ok(
      'other_account_only',
      '200 Profile only has a different bank account: no match, core-server creates',
      ['docs', 'code'],
      list([{ ...BANK_SAMPLE, profile: '{{query.profile}}', account_number: '000123456789', ifsc_code: 'SBIN0000001', bank_name: 'STATE BANK OF INDIA' }]),
    ),
    ok('same_account_other_profile', '200 Stored accounts but on another profile: no match, core-server creates', ['code'], eachStored({ profile: OTHER_PROFILE })),
    ok(
      'old_id_null',
      '200 Matching account with old_id null: adopted without an old id',
      ['code'],
      eachStored({ old_id: null }),
      'Mandate creation later fails with 404 "FP old ID not found for bank account".',
    ),
    ...v2Failures.map((preset) => ({ ...preset, note: preset.note ?? SWALLOWED })),
  ],
};

const createBank: Endpoint = {
  id: 'fp.bank_accounts.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/bank_accounts',
  title: 'Create bank account',
  caller: 'BankService.createBankAccountOnce (bank.service.ts:87)',
  trigger: BANK_TRIGGER,
  reads: ['id', 'old_id'],
  docs: `${DOCS}#create-a-bank-account`,
  resource: { type: 'bank_account', op: 'create' },
  defaultPreset: 'ok',
  presets: [
    ok('ok', '200 Bank account created with an integer old_id', ['prod'], { '...': '{{res}}' }, 'Response shape seen 168 times in prod (old_id up to 7580).'),
    ok(
      'ok_old_id_null',
      '200 Created but old_id null: mandates for this bank fail later',
      ['code'],
      { '...': '{{res}}', old_id: null },
      'core-server stores fpOldId null; MandateService throws 404 "FP old ID not found for bank account. Cannot create mandate."',
    ),
    ok(
      'ok_branch_unknown',
      '200 Created, IFSC branch details not in FP master (branch fields null)',
      ['unverified'],
      { '...': '{{res}}', bank_name: null, branch_name: null, branch_address: null, branch_city: null, branch_district: null, branch_state: null, branch_contact_number: null },
    ),
    invalid('account_number_length', '400 account_number not 9-18 digits', [['account_number', 'Min and Max character length is 9 and 18']], ['docs', 'unverified'], 'Error is thrown; onboarding continues without a bank, mandate path fails.'),
    invalid('account_number_not_numeric', '400 account_number has non-digit characters', [['account_number', 'This should only contain integer']], ['docs', 'unverified']),
    invalid(
      'type_not_allowed',
      "400 type not allowed (core-server maps NRE/NRO to nre_savings/nro_savings)",
      [['type', 'Allowed values are savings, current, nre, nro']],
      ['docs', 'code', 'unverified'],
    ),
    invalid(
      'type_not_supported_on_gateway',
      '400 Only savings accounts are supported on the cybrillapoa gateway',
      [['type', 'Only savings bank account type is supported']],
      ['docs', 'unverified'],
      'core-server sends current for CA accounts.',
    ),
    invalid('ifsc_invalid', '400 ifsc_code not a valid IFSC', [['ifsc_code', 'not a valid IFSC code']], ['unverified']),
    fail('ifsc_not_found', '404 IFSC not in FP master', 404, 'No ifsc found with given input', ['unverified'], 'Modelled on the prod "No pinCode found with given input" lookup failure.', 'RESOURCE_NOT_FOUND'),
    nameRule('holder_name_special_characters', '400 primary_account_holder_name has special characters', 'primary_account_holder_name', ['unverified']),
    fail('account_already_exists', '400 Bank account already exists for this profile', 400, 'Bank account with given account_number and ifsc_code already exists for the profile', ['unverified'], 'core-server looks the account up first to avoid this.'),
    profileNotFound,
    jsonParseError,
    ...v2Failures,
  ],
};

// ---------------------------------------------------------------------------
// MF investment accounts
// ---------------------------------------------------------------------------

const listAccounts: Endpoint = {
  id: 'fp.mf_investment_accounts.list',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/mf_investment_accounts',
  title: 'Find investment accounts by PAN',
  caller: `OnboardingService.findInvestmentAccountByPan (${SERVICE}:1698)`,
  trigger: `${START_ONBOARDING} -> ensureInvestmentAccount, when fp_investor has no investmentAccountId`,
  reads: ['data[].id', 'data[].old_id', 'data[].primary_investor'],
  docs: `${DOCS}#list-all-mf-investment-accounts`,
  resource: { type: 'mf_investment_account', op: 'list', filters: { primary_investor_pan: 'primary_investor_pan' } },
  defaultPreset: 'stored',
  presets: [
    ...storedAndEmpty('Investment account', 'Only an account whose primary_investor equals the profile id is adopted.'),
    ok(
      'migrated_unlinked',
      '200 Migrated account for this PAN with no investor profile linked: not adopted, core-server creates',
      ['docs', 'code'],
      list([{ ...MFIA_SAMPLE, id: 'mfia_6c8e0a2b4d1f43a5c7e9b1d3f5a7c9e1', old_id: 4210, primary_investor_pan: '{{query.primary_investor_pan}}', primary_investor: null, primary_investor_old_id: 4210 }]),
      'FP docs list example includes such an account (primary_investor null).',
    ),
    ok('other_profile', '200 Stored accounts linked to another profile: not adopted, core-server creates', ['code'], eachStored({ primary_investor: OTHER_PROFILE })),
    ok('old_id_null', '200 Matching account with old_id null: adopted without investmentAccountOldId', ['code'], eachStored({ old_id: null }), 'Holdings and other old-id APIs then have no id to use.'),
    ...v2Failures.map((preset) => ({ ...preset, note: preset.note ?? SWALLOWED })),
  ],
};

/** FP fills primary_investor_pan from the linked profile; the template cannot read other objects, so set it here. */
function linkPrimaryInvestorPan({ object, response }: { object: Record<string, unknown> | null; response: unknown }): void {
  if (!object) return;
  const pan = getObject('investor_profile', object.primary_investor)?.pan;
  if (typeof pan !== 'string') return;
  saveObject('mf_investment_account', { id: object.id, primary_investor_pan: pan });
  if (response && typeof response === 'object' && !Array.isArray(response)) (response as Record<string, unknown>).primary_investor_pan = pan;
}

const createAccount: Endpoint = {
  id: 'fp.mf_investment_accounts.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/mf_investment_accounts',
  title: 'Create investment account',
  caller: `OnboardingService.createInvestmentAccount (${SERVICE}:1437)`,
  trigger: `${START_ONBOARDING} -> ensureInvestmentAccount, when no account for this profile exists`,
  reads: ['id', 'old_id'],
  docs: `${DOCS}#create-an-mf-investment-account`,
  resource: { type: 'mf_investment_account', op: 'create' },
  defaultPreset: 'ok',
  afterSuccess: linkPrimaryInvestorPan,
  presets: [
    ok('ok', '200 Investment account created (folio_defaults as sent, rest null)', ['prod', 'docs'], { '...': '{{res}}' }, 'Request {primary_investor, holding_pattern single, folio_defaults {}} seen 469 times in prod.'),
    ok(
      'ok_old_id_null',
      '200 Created but old_id null: investmentAccountOldId not stored',
      ['code'],
      { '...': '{{res}}', old_id: null },
      'Holdings (/api/oms/investment_accounts/:old_id) cannot be called for this user.',
    ),
    invalid('holding_pattern_not_supported', '400 holding_pattern other than single', [['holding_pattern', 'Supported values: single']], ['docs', 'unverified']),
    nameRule('investor_name_special_characters', '400 AMFI: investor name has special characters', 'primary_investor', ['docs', 'unverified'], 'Error is logged; onboarding continues with investmentAccountId null and orders fail later.'),
    ...mobileRules('folio_defaults.communication_mobile_number', ['docs', 'unverified']),
    ...emailRules('folio_defaults.communication_email_address', ['docs', 'unverified']),
    invalid(
      'folio_default_not_on_profile',
      '400 A folio_defaults id does not belong to primary_investor',
      [['folio_defaults.communication_address', 'address does not belong to the primary investor']],
      ['unverified'],
    ),
    fail('primary_investor_not_found', '404 primary_investor profile not found', 404, 'No investor profile found with given input', ['unverified'], undefined, 'RESOURCE_NOT_FOUND'),
    fail(
      'account_already_exists',
      '400 Investment account already exists for this PAN and holding pattern',
      400,
      'Investment account with the given primary investor and holding pattern already exists',
      ['unverified'],
      'Not documented; core-server looks accounts up by PAN first.',
    ),
    jsonParseError,
    ...v2Failures,
  ],
};

const getAccount: Endpoint = {
  id: 'fp.mf_investment_accounts.get',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/mf_investment_accounts/:id',
  title: 'Fetch investment account',
  caller: `OnboardingService.getInvestmentAccount (${SERVICE}:1620) from reconcileAccountFolioDefaults (${SERVICE}:1635)`,
  trigger: 'End of handleStartOnboarding (folio_defaults reconcile)',
  reads: [
    'folio_defaults.communication_email_address',
    'folio_defaults.communication_mobile_number',
    'folio_defaults.communication_address',
    'folio_defaults.payout_bank_account',
  ],
  docs: `${DOCS}#fetch-an-mf-investment-account`,
  resource: { type: 'mf_investment_account', op: 'get', idFrom: 'param' },
  defaultPreset: 'ok',
  presets: [
    ok('ok', '200 Account as stored (folio_defaults set by the earlier PATCHes)', ['docs'], { '...': '{{res}}' }),
    ok(
      'folio_defaults_all_null',
      '200 All communication defaults and payout bank null: core-server backfills all four',
      ['code'],
      {
        '...': '{{res}}',
        folio_defaults: { '...': '{{res.folio_defaults}}', communication_email_address: null, communication_mobile_number: null, communication_address: null, payout_bank_account: null },
      },
    ),
    ok(
      'folio_defaults_partial',
      '200 Email and payout bank null: core-server backfills those two',
      ['code'],
      { '...': '{{res}}', folio_defaults: { '...': '{{res.folio_defaults}}', communication_email_address: null, payout_bank_account: null } },
    ),
    ok(
      'with_nominee',
      '200 Account with one nominee at 100%',
      ['docs'],
      {
        '...': '{{res}}',
        folio_defaults: {
          '...': '{{res.folio_defaults}}',
          nominee1: 'relp_4f6a8c0e2b3d45f7a9c1e3b5d7f9a1c3',
          nominee1_allocation_percentage: 100,
          nominee1_identity_proof_type: 'pan',
          nominations_info_visibility: 'show_all_nominee_names',
        },
      },
    ),
    ok('unlinked', '200 Account with no primary_investor (migrated folio account)', ['docs'], { '...': '{{res}}', primary_investor: null, primary_investor_old_id: 4210 }),
    notFound('investment account'),
    ...v2Failures.map((preset) => ({ ...preset, note: preset.note ?? 'Error is logged; folio_defaults reconcile is skipped.' })),
  ],
};

const updateAccount: Endpoint = {
  id: 'fp.mf_investment_accounts.update',
  flow: FLOW,
  partner: 'FP',
  method: 'PATCH',
  path: '/v2/mf_investment_accounts',
  title: 'Update investment account folio_defaults',
  caller: `OnboardingService.updateInvestmentAccount (${SERVICE}:1515)`,
  trigger: 'After each mobile/email/address/bank attach, folio_defaults reconcile, address sync, POST /v1/wealth/nominees (saveNominees)',
  reads: ['error.message', 'error.code', 'error.errors (on 400/422)'],
  docs: `${DOCS}#update-an-mf-investment-account`,
  resource: { type: 'mf_investment_account', op: 'update', idFrom: 'body' },
  defaultPreset: 'ok',
  presets: [
    ok('ok', '200 folio_defaults updated', ['prod', 'docs'], { '...': '{{res}}' }, 'PATCH request seen 1743 times in prod. Only nominee saves surface errors to the app; attach paths swallow them.'),
    ...mobileRules('folio_defaults.communication_mobile_number', ['docs', 'code', 'unverified'], RETHROWN),
    ...emailRules('folio_defaults.communication_email_address', ['docs', 'code', 'unverified'], RETHROWN),
    nameRule('investor_name_special_characters', '400 AMFI: investor name has special characters', 'primary_investor', ['docs', 'code', 'unverified'], RETHROWN),
    invalid('nominee_name_same_as_investor', '400 AMFI: nominee name same as investor name', [['folio_defaults.nominee1', 'Nominee name should not be same as investor name']], ['docs', 'code', 'unverified'], RETHROWN),
    invalid('nominee_names_not_unique', '400 AMFI: nominee names are not unique', [['folio_defaults.nominee2', 'Nominee names should be unique']], ['docs', 'code', 'unverified'], RETHROWN),
    invalid(
      'nominee_identity_proof_required',
      '400 nominee1_identity_proof_type required for an adult nominee (core-server sends null without PAN)',
      [['folio_defaults.nominee1_identity_proof_type', 'nominee1_identity_proof_type is mandatory if the nominee is not a minor']],
      ['docs', 'code', 'unverified'],
      RETHROWN,
    ),
    invalid(
      'nominee_allocation_not_100',
      '400 Nominee allocation percentages do not add up to 100',
      [['folio_defaults.nominee1_allocation_percentage', 'Sum of nominee allocation percentages should be 100']],
      ['code', 'unverified'],
      RETHROWN,
    ),
    invalid(
      'nominations_visibility_invalid',
      '400 nominations_info_visibility not an allowed value',
      [['folio_defaults.nominations_info_visibility', 'Allowed values are show_all_nominee_names, show_nomination_status']],
      ['docs', 'unverified'],
      RETHROWN,
    ),
    invalid('folio_default_not_found', '400 A folio_defaults id does not exist or belongs to another profile', [['folio_defaults.nominee1', 'related_party not found for the primary investor']], ['unverified'], RETHROWN),
    unprocessable(
      'folio_defaults_not_allowed',
      '422 folio_defaults not allowed: account is linked by primary_investor_old_id',
      'folio_defaults_not_allowed',
      'folio_defaults can be set only when primary_investor is an investor profile',
      null,
      ['docs', 'code', 'unverified'],
      `Docs rule (adopted migrated accounts). ${RETHROWN}`,
    ),
    unprocessable(
      'nominee_details_incomplete',
      '422 Nominee related party is missing mandatory details',
      'invalid_nominee',
      'Nominee details are incomplete',
      [['folio_defaults.nominee1', 'date_of_birth is mandatory for the nominee']],
      ['code', 'unverified'],
      RETHROWN,
    ),
    unprocessable(
      'nominee_proof_mismatch',
      '422 Identity proof type has no matching number on the related party',
      'identity_proof_mismatch',
      'nominee1_identity_proof_type is pan but the related party has no pan',
      [['folio_defaults.nominee1_identity_proof_type', 'pan not present in related party']],
      ['docs', 'code', 'unverified'],
      RETHROWN,
    ),
    invalid('primary_investor_immutable', '400 primary_investor cannot be modified once set', [['primary_investor', 'Once a value is set, this cannot be modified']], ['docs', 'unverified']),
    notFound('investment account'),
    jsonParseError,
    ...v2Failures,
  ],
};

// ---------------------------------------------------------------------------
// Related parties (nominees)
// ---------------------------------------------------------------------------

const createRelatedParty: Endpoint = {
  id: 'fp.related_parties.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/related_parties',
  title: 'Create nominee (related party)',
  caller: `OnboardingService.saveNominees (${SERVICE}:1300)`,
  trigger: 'POST /v1/wealth/nominees, once per new or changed nominee, then PATCH investment account',
  reads: ['id', 'error.message', 'error.code', 'error.errors (on 400/422)'],
  docs: `${DOCS}#create-a-related-party`,
  resource: { type: 'related_party', op: 'create' },
  defaultPreset: 'ok',
  presets: [
    ok(
      'ok',
      '200 Related party created with the contact details sent',
      ['docs', 'code'],
      { '...': '{{res}}', pan: '{{req.pan}}', email_address: '{{req.email_address}}', phone_number: '{{req.phone_number}}', address: '{{req.address}}' },
    ),
    ok(
      'ok_contact_details_ignored',
      '200 Created but email/phone/address dropped (still "upcoming" attributes in docs)',
      ['docs', 'unverified'],
      { '...': '{{res}}', pan: '{{req.pan}}', email_address: null, phone_number: null, address: null },
    ),
    nameRule('name_special_characters', '400 name has special characters or numbers', 'name', ['docs', 'unverified'], RETHROWN),
    invalid('name_too_long', '400 name longer than 40 characters', [['name', 'Max character length is 40']], ['docs', 'unverified'], RETHROWN),
    invalid('name_same_as_investor', '400 AMFI: nominee name same as investor name', [['name', 'Nominee name should not be same as investor name']], ['docs', 'unverified'], RETHROWN),
    invalid(
      'relationship_invalid',
      '400 relationship not an allowed value',
      [
        [
          'relationship',
          'Allowed values are father, mother, court_appointed_legal_guardian, aunt, brother_in_law, brother, daughter, daughter_in_law, father_in_law, grand_daughter, grand_father, grand_mother, grand_son, mother_in_law, nephew, niece, sister, sister_in_law, son, son_in_law, spouse, uncle, others',
        ],
      ],
      ['docs', 'unverified'],
      RETHROWN,
    ),
    invalid('date_of_birth_invalid', '400 date_of_birth not in yyyy-mm-dd', [['date_of_birth', 'date_of_birth should be in yyyy-mm-dd format']], ['docs', 'unverified'], RETHROWN),
    invalid('pan_for_minor', '400 pan given for a minor nominee', [['pan', 'pan can be given only if related party age > 18 years']], ['docs', 'code', 'unverified'], RETHROWN),
    invalid(
      'contact_details_for_minor',
      '400 email/phone/address given for a minor nominee',
      [
        ['email_address', 'email_address can be given only if related party age > 18 years'],
        ['phone_number', 'phone_number can be given only if related party age > 18 years'],
      ],
      ['docs', 'code', 'unverified'],
      RETHROWN,
    ),
    invalid('pan_invalid', '400 pan is not a valid PAN', [['pan', 'not a valid pan']], ['unverified'], RETHROWN),
    ...mobileRules('phone_number.number', ['docs', 'unverified'], RETHROWN),
    unprocessable(
      'guardian_required',
      '422 Minor nominee needs guardian details',
      'guardian_details_required',
      'guardian_name is mandatory if the related party is a minor',
      [['guardian_name', 'must not be blank']],
      ['code', 'unverified'],
      `core-server never sends guardian fields. ${RETHROWN}`,
    ),
    fail(
      'pincode_not_found',
      '404 No pinCode found with given input (nominee address)',
      404,
      'No pinCode found with given input',
      ['unverified'],
      'Prod message from POST /v2/addresses; 404 is not rethrown, so the app gets a 500.',
      'RESOURCE_NOT_FOUND',
    ),
    profileNotFound,
    jsonParseError,
    ...v2Failures,
  ],
};

export const onboardingFlow: Flow = {
  name: FLOW,
  description:
    'FP investor provisioning: investor profile, phone, email, address, bank account, MF investment account (folio_defaults) and nominees, in the order handleStartOnboarding calls them.',
  resources: [
    { type: 'investor_profile', idPrefix: 'invp_', sample: PROFILE_SAMPLE },
    { type: 'phone_number', idPrefix: 'phone_', sample: PHONE_SAMPLE },
    { type: 'email_address', idPrefix: 'email_', sample: EMAIL_SAMPLE },
    { type: 'address', idPrefix: 'addr_', sample: ADDRESS_SAMPLE },
    { type: 'bank_account', idPrefix: 'bac_', oldId: true, sample: BANK_SAMPLE },
    { type: 'mf_investment_account', idPrefix: 'mfia_', oldId: true, sample: MFIA_SAMPLE },
    { type: 'related_party', idPrefix: 'relp_', sample: RELATED_PARTY_SAMPLE },
  ],
  endpoints: [
    listProfiles,
    createProfile,
    getProfile,
    updateProfile,
    listAccounts,
    createAccount,
    listPhones,
    createPhone,
    listEmails,
    createEmail,
    listAddresses,
    createAddress,
    listBanks,
    createBank,
    getAccount,
    updateAccount,
    createRelatedParty,
  ],
};
