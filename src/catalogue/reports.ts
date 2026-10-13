import { v2Error, v2Failures } from './common.ts';
import type { Endpoint, Flow, Preset, Source } from './types.ts';

const FLOW = 'Reports';

const MAIN = { isin: 'INF109K01761', name: 'ICICI PRUDENTIAL MULTI-ASSET FUND - DIRECT PLAN - GROWTH', nav: 774.0462 };
const LIQUID = { isin: 'INF000TEST02', name: 'SAMPLE LIQUID FUND - DIRECT PLAN - GROWTH', nav: 1052.3418 };

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

type SchemeInput = {
  fund?: { isin: string; name: string; nav: number };
  units: number;
  redeemableUnits?: number;
  invested: number;
  type?: string;
  payout?: number;
};

/** One scheme row as FP returns it; market values are units x NAV so the numbers always agree. */
function scheme({ fund = MAIN, units, redeemableUnits = units, invested, type = 'GROWTH', payout = 0 }: SchemeInput): Record<string, unknown> {
  return {
    isin: fund.isin,
    name: fund.name,
    type,
    holdings: { as_on: '{{today}}', units, redeemable_units: redeemableUnits },
    market_value: { as_on: '{{yesterday}}', amount: round2(units * fund.nav), redeemable_amount: round2(redeemableUnits * fund.nav) },
    invested_value: { as_on: '{{today}}', amount: invested },
    payout: { as_on: '{{today}}', amount: payout },
    nav: { as_on: '{{yesterday}}', value: fund.nav },
  };
}

function folio(folioNumber: string, ...schemes: Record<string, unknown>[]): Record<string, unknown> {
  return { folio_number: folioNumber, schemes };
}

function holdings(id: string, label: string, source: Source[], folios: unknown[], note?: string): Preset {
  return { id, label, source, status: 200, body: { id: '{{params.id}}', folios }, note };
}

const holdingsPresets: Preset[] = [
  holdings(
    'one_folio_fully_redeemable',
    '200 One folio, everything redeemable (in gain)',
    ['docs', 'code'],
    [folio('12345678', scheme({ units: 12.9195, invested: 9500 }))],
    'Folio 12345678 / INF109K01761 match the mock purchases, so core-server attributes it. Prod saw 30 s timeouts here: use network mode "timeout" to test that.',
  ),
  holdings(
    'partly_redeemable',
    '200 Partly redeemable: units pending allotment or under lock-in',
    ['docs', 'code'],
    [folio('12345678', scheme({ units: 12.9195, redeemableUnits: 8.4211, invested: 9500 }))],
    'core-server values the folio by redeemable_amount and pro-rates invested by redeemable_units / units.',
  ),
  holdings(
    'nothing_redeemable',
    '200 Holdings exist but nothing redeemable (all locked / unsettled)',
    ['docs', 'code'],
    [folio('12345678', scheme({ units: 12.9195, redeemableUnits: 0, invested: 9500 }))],
    'Folio is dropped from GET /wealth/folios (withdrawable amount 0).',
  ),
  holdings(
    'two_folios_same_scheme',
    '200 Two folios of the same scheme',
    ['docs'],
    [folio('12345678', scheme({ units: 6.4597, invested: 4750 })), folio('87654321', scheme({ units: 6.4598, invested: 4750 }))],
    'Withdrawals split across folios (one POST per folio). 87654321 has no stored purchase, so core-server logs "Folio not attributable".',
  ),
  holdings(
    'two_schemes_one_folio',
    '200 One folio holding two schemes',
    ['docs'],
    [folio('12345678', scheme({ units: 12.9195, invested: 9500 }), scheme({ fund: LIQUID, units: 4.7513, invested: 4950 }))],
    'Second ISIN is illustrative; core-server merges holdings per ISIN.',
  ),
  holdings('large_gain', '200 Large gain (current value 25% above invested)', ['docs'], [folio('12345678', scheme({ units: 12.9195, invested: 8000 }))]),
  holdings('loss', '200 Loss (current value below invested)', ['docs'], [folio('12345678', scheme({ units: 12.9195, invested: 12000 }))]),
  holdings(
    'tiny_balance',
    '200 Tiny balance below minimum withdrawal (Rs 0.85)',
    ['code', 'unverified'],
    [folio('12345678', scheme({ units: 0.0011, invested: 0.8 }))],
    'core-server does not check min_withdrawal_amount; FP may reject the redemption (see POST amount_below_min).',
  ),
  holdings(
    'idcw_with_payout',
    '200 IDCW payout scheme with a payout recorded',
    ['docs'],
    [folio('12345678', scheme({ units: 12.9195, invested: 9500, type: 'DIV_PAYOUT', payout: 125.5 }))],
    'core-server ignores type and payout.',
  ),
  holdings(
    'fully_redeemed_folio',
    '200 Folio still listed after full redemption (all zero)',
    ['unverified'],
    [folio('12345678', scheme({ units: 0, invested: 0 }))],
  ),
  holdings('empty', '200 No folios (folios: [])', ['docs'], [], 'FP docs: an empty array is returned if no folios exist.'),
  v2Error('not_found', '404 Investment account not found', 404, 'resource not found', ['docs', 'unverified'], { code: 'RESOURCE_NOT_FOUND' }),
  ...v2Failures,
];

const COLUMNS = ['mf_investment_account', 'invested_amount', 'current_value', 'unrealized_gain', 'absolute_return', 'cagr', 'xirr'];

function returns(id: string, label: string, source: Source[], values: Array<number | null> | null, note?: string): Preset {
  return {
    id,
    label,
    source,
    status: 200,
    note,
    body: {
      object: 'transaction_report',
      report: {
        type: 'standard',
        standard: { name: 'investment_account_wise_returns', desc: 'This report lists returns for an investment account' },
      },
      data: { rows: values ? [['{{req.mf_investment_account}}', ...values]] : [], columns: COLUMNS },
      filter_by: { mf_investment_account: '{{req.mf_investment_account}}', traded_on_to: null },
    },
  };
}

const returnsPresets: Preset[] = [
  returns('positive', '200 Positive returns (FP docs example)', ['docs'], [159923.28, 177278.52, 17355.24, 10.85, 5.29, 6.25]),
  returns('negative', '200 Negative returns', ['docs', 'unverified'], [12000, 10000.29, -1999.71, -16.66, -9.12, -11.48]),
  returns('zero_new_investor', '200 New investor: all zero', ['unverified'], [0, 0, 0, 0, 0, 0], 'E.g. order placed but not yet allotted.'),
  returns(
    'null_cagr_xirr',
    '200 cagr and xirr null (too new to compute)',
    ['unverified'],
    [9500, 10000.29, 500.29, 5.27, null, null],
    'core-server turns null into 0.',
  ),
  returns(
    'extreme_xirr',
    '200 Very high xirr / cagr after a few days of holding',
    ['unverified'],
    [9500, 10000.29, 500.29, 5.27, 412.37, 845.12],
    'Annualising a 2-day gain; only cagr and xirr reach the app.',
  ),
  returns('empty_rows', '200 No rows (report empty)', ['unverified'], null, 'core-server falls back to all zero.'),
  v2Error('invalid_account', '400 mf_investment_account invalid', 400, 'mf_investment_account is invalid', ['unverified'], {
    errors: [{ field: 'mf_investment_account', message: 'is invalid' }],
  }),
  ...v2Failures,
];

const getHoldings: Endpoint = {
  id: 'fp.holdings.get',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/api/oms/investment_accounts/:id/holdings',
  title: 'Holdings report (folios, units, redeemable amounts)',
  caller: 'InvestorReportingService.getHoldingsReport (investor-reporting.service.ts:135)',
  trigger: 'GET /v1/wealth/holdings, /portfolio/summary, /folios, /withdrawals/preview, POST /withdrawals, GET /redemption/info (:id is the integer mfia old_id)',
  reads: [
    'folios[].folio_number',
    'folios[].schemes[].isin / name',
    'schemes[].invested_value.amount',
    'schemes[].market_value.amount / as_on / redeemable_amount',
    'schemes[].holdings.units / redeemable_units',
  ],
  docs: 'https://fintechprimitives.com/docs/api/#generate-holdings-report',
  defaultPreset: 'one_folio_fully_redeemable',
  presets: holdingsPresets,
};

const accountReturns: Endpoint = {
  id: 'fp.reports.investment_account_wise_returns',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/transactions/reports/investment_account_wise_returns',
  title: 'Investment account returns (XIRR / CAGR)',
  caller: 'InvestorReportingService.fetchSummaryFromFp (investor-reporting.service.ts:152)',
  trigger: 'GET /v1/wealth/portfolio/summary',
  reads: ['data.columns[]', 'data.rows[0][] by column: invested_amount, current_value, unrealized_gain, absolute_return, cagr, xirr (only cagr and xirr reach the app)'],
  docs: 'https://fintechprimitives.com/docs/api/#investment-account-wise-returns',
  defaultPreset: 'positive',
  presets: returnsPresets,
};

export const reportsFlow: Flow = {
  name: FLOW,
  description: 'Holdings report (folios and redeemable units) and investment-account returns used by portfolio and withdrawal screens.',
  resources: [],
  endpoints: [getHoldings, accountReturns],
};
