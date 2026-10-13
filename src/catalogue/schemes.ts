import { gatewayNotFound, v2Error, v2Failures } from './common.ts';
import type { Endpoint, Flow, Preset, Source } from './types.ts';

type Threshold = Record<string, unknown>;

const MAX = 999999999;

function lumpsum(min = 5000, additionalMin = 1000): Threshold {
  return {
    type: 'lumpsum',
    amount_min: min,
    additional_amount_min: additionalMin,
    amount_max: MAX,
    additional_amount_max: MAX,
    amount_multiples: 1,
    additional_amount_multiples: 1,
  };
}

const withdrawal: Threshold = {
  type: 'withdrawal',
  amount_min: 0.01,
  amount_max: MAX,
  amount_multiples: 0.01,
  units_min: 0.001,
  units_max: MAX,
  units_multiples: 0.001,
};

const switchIn: Threshold = { type: 'switch_in', amount_min: 1000, amount_max: MAX, amount_multiples: 1 };

const switchOut: Threshold = { ...withdrawal, type: 'switch_out' };

const ALL_DATES = Array.from({ length: 28 }, (_, index) => index + 1);

function sip(frequency: string, min: number, dates: number[] = [], extra: Threshold = {}): Threshold {
  return { type: 'sip', frequency, amount_min: min, amount_max: MAX, amount_multiples: 1, installments_min: 6, dates, ...extra };
}

const dailySip = sip('daily', 20);
const calendarDailySip = sip('calendar_day_daily', 20);
const monthlySip = sip('monthly', 100, ALL_DATES);

/** The real prod scheme plan (INF109K01761, recorded via Bruno) in FP's threshold order. */
const REAL_THRESHOLDS = [lumpsum(), withdrawal, switchIn, switchOut, dailySip, calendarDailySip, monthlySip];

function plan(overrides: Record<string, unknown> = {}, thresholds: Threshold[] | null = REAL_THRESHOLDS): Record<string, unknown> {
  const body: Record<string, unknown> = {
    object: 'mf_scheme_plan',
    gateway: 'cybrillapoa',
    mf_scheme: { name: 'ICICI PRUDENTIAL MULTI-ASSET FUND - GROWTH' },
    mf_fund: { name: 'ICICI PRUDENTIAL MUTUAL FUND' },
    isin: '{{params.isin}}',
    type: 'regular',
    option: 'growth',
    idcw_option: null,
    active: true,
    ...overrides,
  };
  if (thresholds !== null) body.thresholds = thresholds;
  return body;
}

function preset(id: string, label: string, source: Source[], body: unknown, note?: string): Preset {
  return { id, label, source, status: 200, body, note };
}

const presets: Preset[] = [
  preset(
    'active_regular_growth',
    '200 Active regular growth plan: lumpsum, withdrawal, daily + monthly SIP',
    ['prod'],
    plan(),
    'Real prod response. core-server ignores switch_in/switch_out and calendar_day_daily SIP.',
  ),
  preset(
    'monthly_sip_only',
    '200 Monthly SIP only (no daily SIP threshold)',
    ['docs'],
    plan({}, [lumpsum(), withdrawal, monthlySip]),
    'investmentLimits.sip has monthly only; daily SIP is not offered.',
  ),
  preset(
    'daily_sip_only',
    '200 Daily SIP only (no monthly SIP threshold)',
    ['docs'],
    plan({}, [lumpsum(), withdrawal, dailySip]),
    'investmentLimits.sip has daily only; monthly SIP is not offered.',
  ),
  preset('no_sip', '200 No SIP thresholds (lumpsum and withdrawal only)', ['docs'], plan({}, [lumpsum(), withdrawal, switchIn, switchOut]), 'investmentLimits.sip is {}.'),
  preset(
    'other_sip_frequencies_only',
    '200 SIP only in weekly / quarterly frequencies (ignored by core-server)',
    ['docs'],
    plan({}, [lumpsum(), withdrawal, sip('day_in_a_week', 500), sip('quarterly', 1500, ALL_DATES)]),
    'core-server keeps only daily and monthly, so investmentLimits.sip ends up {}.',
  ),
  preset(
    'limited_sip_dates',
    '200 Monthly SIP allowed only on 1, 7, 10, 15, 20 and 25',
    ['docs'],
    plan({}, [lumpsum(), withdrawal, dailySip, sip('monthly', 100, [1, 7, 10, 15, 20, 25])]),
    'allowedDates is passed to the app as-is.',
  ),
  preset(
    'monthly_sip_without_dates',
    '200 Monthly SIP threshold without a dates key',
    ['unverified'],
    plan({}, [lumpsum(), withdrawal, dailySip, { type: 'sip', frequency: 'monthly', amount_min: 100, amount_max: MAX, amount_multiples: 1, installments_min: 6 }]),
    'core-server omits allowedDates for monthly SIP.',
  ),
  preset(
    'low_minimums',
    '200 Low minimums: lumpsum 100, additional 100, monthly SIP 100, daily SIP 20',
    ['docs'],
    plan({}, [lumpsum(100, 100), withdrawal, dailySip, monthlySip]),
  ),
  preset(
    'high_minimums',
    '200 High minimums: lumpsum 10,000 (additional 5,000), monthly SIP 1,000, daily SIP 100',
    ['unverified'],
    plan({}, [lumpsum(10000, 5000), withdrawal, sip('daily', 100), sip('monthly', 1000, ALL_DATES)]),
    'Small orders fail core-server amount validation.',
  ),
  preset(
    'no_max_amounts',
    '200 Thresholds without amount_max (core-server reads max as 0)',
    ['unverified'],
    plan({}, [
      { type: 'lumpsum', amount_min: 5000, additional_amount_min: 1000, amount_multiples: 1 },
      { type: 'withdrawal', amount_min: 0.01, units_min: 0.001 },
      { type: 'sip', frequency: 'monthly', amount_min: 100, installments_min: 6, dates: ALL_DATES },
    ]),
    'amount_max || 0 makes every maxAmount 0, so amount validation can reject all amounts.',
  ),
  preset('sip_only_no_lumpsum', '200 No lumpsum threshold (SIP only scheme)', ['unverified'], plan({}, [withdrawal, dailySip, monthlySip]), 'investmentLimits.lumpsum is undefined.'),
  preset('inactive', '200 Inactive plan (active: false)', ['docs'], plan({ active: false }), 'isActive false: the fund is shown as not investable.'),
  preset(
    'direct_plan',
    '200 Direct plan (type direct)',
    ['docs'],
    plan({ type: 'direct', mf_scheme: { name: 'ICICI PRUDENTIAL MULTI-ASSET FUND - DIRECT PLAN - GROWTH' } }),
    'planType becomes "Direct".',
  ),
  preset(
    'idcw_payout',
    '200 IDCW option with payout',
    ['docs'],
    plan({ option: 'idcw', idcw_option: 'payout', mf_scheme: { name: 'ICICI PRUDENTIAL MULTI-ASSET FUND - IDCW' } }),
    'core-server does not read option today.',
  ),
  preset(
    'idcw_reinvestment',
    '200 IDCW option with reinvestment',
    ['docs'],
    plan({ option: 'idcw', idcw_option: 'reinvestment', mf_scheme: { name: 'ICICI PRUDENTIAL MULTI-ASSET FUND - IDCW REINVESTMENT' } }),
  ),
  preset('empty_thresholds', '200 Empty thresholds array', ['unverified'], plan({}, []), 'No lumpsum, withdrawal or SIP limits at all.'),
  preset(
    'missing_thresholds',
    '200 thresholds key missing',
    ['unverified'],
    plan({}, null),
    'core-server iterates thresholds without a guard: TypeError, the fund call fails with 500.',
  ),
  preset(
    'not_expanded',
    '200 mf_scheme / mf_fund not expanded (ids instead of objects)',
    ['docs', 'unverified'],
    plan({ mf_scheme: 'INF109K01761', mf_fund: 'icici_prudential_mutual_fund' }),
    'What FP returns without expand. core-server reads mf_scheme.name as undefined.',
  ),
  v2Error('not_found', '404 Scheme plan not found (core-server: NotFoundException)', 404, 'No mf_scheme_plan found with given input', ['code', 'unverified'], {
    code: 'RESOURCE_NOT_FOUND',
  }),
  gatewayNotFound,
  v2Error('expand_missing', '400 expand is mandatory (message unverified)', 400, 'expand is mandatory', ['docs', 'unverified']),
  ...v2Failures,
];

const getSchemePlan: Endpoint = {
  id: 'v2.mf_scheme_plans.get',
  flow: 'Schemes',
  partner: 'FP',
  method: 'GET',
  path: '/v2/mf_scheme_plans/cybrillapoa/:isin',
  title: 'Fetch scheme plan by ISIN (expand=mf_scheme,mf_fund)',
  caller: 'PurchaseService.getFundSchemePlanDetails (fintech-primitives/services/purchase.service.ts:5872)',
  trigger:
    'GET /v1/wealth/funds and /funds/:isin/details on cache miss, mandate URL amount check (verifyBankAccountAndMandate), configured-fund sync (forceRefresh)',
  reads: [
    'type',
    'active',
    'isin',
    'mf_scheme.name',
    'mf_fund.name',
    'thresholds[].type (lumpsum | withdrawal | sip)',
    'thresholds[].frequency (daily | monthly only)',
    'thresholds[].amount_min / amount_max',
    'thresholds[].additional_amount_min / additional_amount_max',
    'thresholds[].dates',
  ],
  docs: 'https://fintechprimitives.com/docs/api/#fetch-a-scheme-plan',
  defaultPreset: 'active_regular_growth',
  presets,
};

export const schemesFlow: Flow = {
  name: 'Schemes',
  description: 'Mutual fund scheme plan lookup by ISIN: plan type, active flag and investment thresholds.',
  resources: [],
  endpoints: [getSchemePlan],
};
