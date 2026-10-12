import type { EndpointVariants } from './types.ts';

interface Cancellation {
  source: 'user' | 'bank' | 'plan';
  at: string | null;
  code: string | null;
}

interface PendingInvestment {
  purchaseId: string;
  investmentOrderId: string | null;
  amount: number;
  debitedOn: string | null;
  fundId: string | null;
  fundName: string | null;
  isin: string | null;
  orderKind: string;
  frequency: string | null;
  expectedAllotmentAt: string | null;
}

interface RefundPendingPayment extends PendingInvestment {
  failedOn: string | null;
  failureReason: string | null;
}

interface OrderDetail {
  sipId: string;
  fundId: string | null;
  fundName: string | null;
  startDate: string | null;
  activatedAt: string | null;
  amount: number;
  frequency: string | null;
  systematic: boolean;
  nextInstallmentDate: string | null;
  unitsAllocationDate: string | null;
  status: string;
  bankId: string | null;
  goal: string | null;
  goalTargetDate: string | null;
  goalTargetAmount: number | null;
  rating: number | null;
  ratingComment: string | null;
  ratedAt: string | null;
  investedAmount: number | null;
  currentValue: number | null;
  pendingInvestmentAmount: number;
  refundPendingAmount: number;
  cancellation: Cancellation | null;
  firstAllotmentAt: string | null;
  orderState: string | null;
  pendingInvestments: PendingInvestment[];
  refundPendingPayments: RefundPendingPayment[];
}

interface OrderListItem {
  id: string;
  fundId: string | null;
  isin: string | null;
  fundName: string | null;
  status: string;
  sipAmount: number;
  frequency: string | null;
  systematic: boolean;
  goal: string | null;
  goalTargetDate: string | null;
  goalTargetAmount: number | null;
  rating: number | null;
  investedAmount: number | null;
  currentValue: number | null;
  pendingInvestmentAmount: number;
  refundPendingAmount: number;
  withdrawableAmount: number;
  orderState: string | null;
  createdAt: string | null;
  startDate: string | null;
  activatedAt: string | null;
  nextInstallmentDate: string | null;
  cancellation: Cancellation | null;
  firstAllotmentAt: string | null;
}

interface UpsertResponse {
  investmentOrderId: string;
  amount: number | string;
  frequency: string | null;
  systematic: boolean;
  startDate: string | null;
  bankId: string | null;
  goal: string | null;
  goalTargetDate: string | null;
  goalTargetAmount: number | null;
  resumedFromInvestmentOrderId: string | null;
}

interface BankVerification {
  status: 'PENDING' | 'FAILED';
  failureCode: 'NAME_MATCH_FAILED' | 'BANK_REJECTED' | 'ATTEMPTS_EXCEEDED' | null;
  nameOnPan: string | null;
  nameAtBank: string | null;
  message: string;
  reasons: string[];
}

const ORDER_ID = 'INV_ORD10000001';
const USER_ID = 'USR10000001';
const BANK_ID = 'BNK_DET10000001';
const PURCHASE_ID = 'mfp_3f9a2c1e7b4d4e8f9a0b1c2d3e4f5a6b';
const REQUEST_ID = '5f0c3c1e-2b7a-4d7e-9a51-0d9a1c2b3e4f';
const ORDER_NOT_FOUND_FOR_USER = `Investment order with id ${ORDER_ID} not found for user ${USER_ID}`;

const badRequest = (message: string) => ({ statusCode: 400, message, error: 'Bad Request' });
const notFound = (message: string) => ({ statusCode: 404, message, error: 'Not Found' });
const conflict = (message: string) => ({ statusCode: 409, message, error: 'Conflict' });
const unprocessable = (errors: Record<string, string>) => ({ status: 422, errors });

const ALL_DATES = Array.from({ length: 28 }, (_, i) => i + 1);

const FUND_MULTI_ASSET = {
  fundId: 'FND10000001',
  schemeName: 'SAMPLE MULTI ASSET FUND - DIRECT PLAN - GROWTH',
  fundName: 'Sample Mutual Fund',
  alias: 'Smart Basket',
  isin: 'INF000TEST01',
  planType: 'Direct',
  isActive: true,
  investmentLimits: {
    sip: {
      daily: { maxAmount: 999999999, minAmount: 100, amountOptions: [101, 251, 501], recommendedAmount: 251 },
      monthly: {
        maxAmount: 999999999,
        minAmount: 500,
        allowedDates: ALL_DATES,
        amountOptions: [1000, 2500, 5000],
        recommendedAmount: 2500,
      },
    },
    lumpsum: {
      maxAmount: 999999999,
      minAmount: 100,
      amountOptions: [1000, 2500, 5000],
      recommendedAmount: 2500,
      additionalInvestment: { maxAmount: 999999999, minAmount: 100 },
    },
    withdrawal: { maxAmount: 999999999, minAmount: 100 },
  },
  allocation: { fd: 25, gold: 10, equity: 65 },
};

const FUND_LIQUID = {
  fundId: 'FND10000002',
  schemeName: 'SAMPLE LIQUID FUND - DIRECT PLAN - GROWTH',
  fundName: 'Sample Mutual Fund',
  alias: null,
  isin: 'INF000TEST02',
  planType: 'Direct',
  isActive: true,
  investmentLimits: {
    sip: {
      monthly: { maxAmount: 0, minAmount: 500, amountOptions: [1000, 2500, 5000], recommendedAmount: 2500 },
    },
    lumpsum: {
      maxAmount: 0,
      minAmount: 500,
      amountOptions: [1000, 2500, 5000],
      recommendedAmount: 2500,
      additionalInvestment: { maxAmount: 0, minAmount: 500 },
    },
  },
  allocation: null,
};

const FUND_ELSS = {
  fundId: 'FND10000003',
  schemeName: 'SAMPLE ELSS TAX SAVER FUND - DIRECT PLAN - GROWTH',
  fundName: 'Sample Mutual Fund',
  alias: 'Tax Saver',
  isin: 'INF000TEST03',
  planType: 'Direct',
  isActive: true,
  investmentLimits: {
    sip: {
      monthly: {
        maxAmount: 999999999,
        minAmount: 500,
        allowedDates: ALL_DATES,
        amountOptions: [1000, 2500, 5000],
        recommendedAmount: 2500,
      },
    },
    lumpsum: {
      maxAmount: 999999999,
      minAmount: 500,
      amountOptions: [1000, 2500, 5000],
      recommendedAmount: 2500,
      additionalInvestment: { maxAmount: 999999999, minAmount: 500 },
    },
    withdrawal: { maxAmount: 999999999, minAmount: 500 },
  },
  allocation: { fd: 5, equity: 95 },
};

const FACT_ABOUT = 'A sample multi asset fund that blends equity growth with debt stability and gold.';
const FACT_STATS = [
  { label: 'Fund size', value: '₹12,345 Cr' },
  { label: 'Expense ratio', value: '0.65%' },
];
const FACT_DETAILS = [
  { label: 'Fund house', value: 'Sample AMC' },
  { label: '3 yr return', value: '15.2%' },
];
const FACT_MANAGER = { bio: '20+ yrs · Sample AMC', name: 'A. Sample', yearsExp: 20 };
const FACT_SUMMARY = {
  title: 'Equity, debt and gold in one fund',
  returns: '~14%',
  category: 'Hybrid',
  riskProfile: 'Aggressive',
  returnsSuffix: 'p.a.* expected',
};
const FACT_HOLDINGS = [
  { name: 'Example Industries Ltd', percent: '8.2%' },
  { name: 'Sample Bank Ltd', percent: '6.1%' },
  { name: 'Demo Gold ETF', percent: '5.4%' },
];
const FACT_ALLOCATION = { debtPercent: 25, equityPercent: 65 };
const NAV_STAT = { label: 'NAV', value: '₹24.56' };
const NAV_DATE_DETAIL = { label: 'NAV as on', value: '9 Oct 2026' };

const SIP_ORDER: OrderDetail = {
  sipId: ORDER_ID,
  fundId: 'FND10000001',
  fundName: 'Sample Multi Asset Fund',
  startDate: '2026-10-15',
  activatedAt: null,
  amount: 2500,
  frequency: 'monthly',
  systematic: true,
  nextInstallmentDate: null,
  unitsAllocationDate: null,
  status: 'amount_selected',
  bankId: null,
  goal: 'Retirement',
  goalTargetDate: '2031-10-10',
  goalTargetAmount: 1000000,
  rating: null,
  ratingComment: null,
  ratedAt: null,
  investedAmount: null,
  currentValue: null,
  pendingInvestmentAmount: 0,
  refundPendingAmount: 0,
  cancellation: null,
  firstAllotmentAt: null,
  orderState: 'needs_you',
  pendingInvestments: [],
  refundPendingPayments: [],
};

const LUMPSUM_ORDER: OrderDetail = {
  ...SIP_ORDER,
  startDate: null,
  amount: 5000,
  frequency: null,
  systematic: false,
  status: 'bank_linked',
  bankId: BANK_ID,
  goal: 'Wealth creation',
};

const sipOrder = (patch: Partial<OrderDetail>): OrderDetail => ({ ...SIP_ORDER, ...patch });
const lumpsumOrder = (patch: Partial<OrderDetail>): OrderDetail => ({ ...LUMPSUM_ORDER, ...patch });

const SIP_PLACED: Partial<OrderDetail> = {
  activatedAt: '2026-10-10T05:42:18.000Z',
  nextInstallmentDate: '2026-10-15',
  status: 'order_placed',
  bankId: BANK_ID,
  orderState: 'getting_invested',
};

const SIP_ALLOTTED: Partial<OrderDetail> = {
  startDate: '2026-08-15',
  activatedAt: '2026-08-10T07:06:12.000Z',
  nextInstallmentDate: '2026-10-15',
  status: 'order_placed',
  bankId: BANK_ID,
  investedAmount: 5000,
  currentValue: 5182.4,
  firstAllotmentAt: '2026-08-18T09:30:00.000Z',
  orderState: 'active',
};

const sipPendingRow: PendingInvestment = {
  purchaseId: PURCHASE_ID,
  investmentOrderId: ORDER_ID,
  amount: 2500,
  debitedOn: '2026-10-09T05:12:00.000Z',
  fundId: 'FND10000001',
  fundName: 'Smart Basket',
  isin: 'INF000TEST01',
  orderKind: 'sip',
  frequency: 'monthly',
  expectedAllotmentAt: '2026-10-13T04:30:00.000Z',
};

const lumpsumPendingRow: PendingInvestment = {
  ...sipPendingRow,
  amount: 5000,
  debitedOn: '2026-10-10T05:48:31.000Z',
  orderKind: 'lumpsum',
  frequency: null,
};

const LIST_ITEM: OrderListItem = {
  id: ORDER_ID,
  fundId: 'FND10000001',
  isin: 'INF000TEST01',
  fundName: 'Sample Multi Asset Fund',
  status: 'bank_linked',
  sipAmount: 2500,
  frequency: 'monthly',
  systematic: true,
  goal: 'Retirement',
  goalTargetDate: '2031-10-10',
  goalTargetAmount: 1000000,
  rating: null,
  investedAmount: null,
  currentValue: null,
  pendingInvestmentAmount: 0,
  refundPendingAmount: 0,
  withdrawableAmount: 0,
  orderState: 'needs_you',
  createdAt: '2026-10-10T05:30:00.000Z',
  startDate: '2026-10-15',
  activatedAt: null,
  nextInstallmentDate: null,
  cancellation: null,
  firstAllotmentAt: null,
};

const listItem = (patch: Partial<OrderListItem>): OrderListItem => ({ ...LIST_ITEM, ...patch });

const LIST_ACTIVE_SIP = listItem({
  status: 'order_placed',
  rating: 4,
  investedAmount: 7500,
  currentValue: 7682.4,
  pendingInvestmentAmount: 2500,
  withdrawableAmount: 5182.4,
  orderState: 'active',
  createdAt: '2026-08-05T07:05:00.000Z',
  startDate: '2026-08-09',
  activatedAt: '2026-08-05T07:06:12.000Z',
  nextInstallmentDate: '2026-11-09',
  firstAllotmentAt: '2026-08-12T09:30:00.000Z',
});

const UPSERT_MONTHLY: UpsertResponse = {
  investmentOrderId: ORDER_ID,
  amount: 2500,
  frequency: 'monthly',
  systematic: true,
  startDate: '2026-10-15',
  bankId: null,
  goal: 'Retirement',
  goalTargetDate: '2031-10-10',
  goalTargetAmount: 1000000,
  resumedFromInvestmentOrderId: null,
};

const upsert = (patch: Partial<UpsertResponse>): UpsertResponse => ({ ...UPSERT_MONTHLY, ...patch });

const PENDING_MESSAGE =
  'We are still verifying this bank account with your bank. This usually takes under a minute, please try again shortly.';
const NAME_MATCH_MESSAGE =
  'We could not confirm this bank account is in your name. Please add a bank account that is in your own name, or ask your bank to update the name on this account.';
const BANK_REJECTED_MESSAGE =
  'Your bank did not confirm this account. Please check the account details or add a different bank account.';
const ATTEMPTS_EXCEEDED_MESSAGE =
  'This bank account has been checked too many times and can no longer be verified. Please add a different bank account.';

const VERIFICATION_PENDING: BankVerification = {
  status: 'PENDING',
  failureCode: null,
  nameOnPan: 'Test User',
  nameAtBank: null,
  message: PENDING_MESSAGE,
  reasons: [],
};
const VERIFICATION_NAME_MATCH: BankVerification = {
  status: 'FAILED',
  failureCode: 'NAME_MATCH_FAILED',
  nameOnPan: 'Test User',
  nameAtBank: 'EXAMPLE TRADERS',
  message: NAME_MATCH_MESSAGE,
  reasons: [
    "The account is in a family member's or a business name",
    'It is a joint account and you are not the first holder',
    'Your bank has your name in a different form from your PAN',
  ],
};
const VERIFICATION_BANK_REJECTED: BankVerification = {
  status: 'FAILED',
  failureCode: 'BANK_REJECTED',
  nameOnPan: 'Test User',
  nameAtBank: null,
  message: BANK_REJECTED_MESSAGE,
  reasons: ['The account is inactive or closed', 'The account number or IFSC is wrong'],
};
const VERIFICATION_ATTEMPTS_EXCEEDED: BankVerification = {
  status: 'FAILED',
  failureCode: 'ATTEMPTS_EXCEEDED',
  nameOnPan: 'Test User',
  nameAtBank: null,
  message: ATTEMPTS_EXCEEDED_MESSAGE,
  reasons: [],
};

const bankNotVerified = (verification: BankVerification) => ({
  error: 'BANK_ACCOUNT_NOT_VERIFIED',
  message: verification.message,
  bankAccountId: BANK_ID,
  verification,
});

const CANCELLATION_CODES =
  'amount_not_available, start_new_sip, investment_or_withdrawal_delay, app_or_trust_issue, custom_reason, investment_returns_not_as_expected, exit_load_not_as_expected, switch_to_other_scheme, fund_manager_changed, investment_goal_complete, mandate_not_ready, invest_later, customer_support_not_satisfactory, amc_support_not_satisfactory';

const CREATE_FAILED = 'Create screen shows "Couldn\'t save your investment details. Tap Continue to retry."';
const BANK_CHANGE_REJECTED =
  'Bank select shows "This SIP\'s AutoPay request is still with the bank, so the account can\'t be moved yet. Continue with the linked account to finish AutoPay, or start a new SIP to use a different one."';
const GOAL_SAVE_FAILED =
  'The SIP details goal editor stays open with "We couldn\'t save your goal just now. Your SIP is unaffected; check your connection and try again."';
const PAYMENT_PROVIDER =
  'Payment screen shows "Our payment partner couldn\'t start this payment. Please try again." with a retry.';
const PAYMENT_ORDER_STATE =
  'Payment screen shows "This order isn\'t ready for payment right now. We\'re refreshing its status." while it re-reads the order.';
const CANCEL_400 = 'Cancel screen shows "This plan can no longer be stopped. Open it again to see where it stands."';
const CANCEL_404 = 'Cancel screen shows "We couldn\'t find this plan. Open it again from your dashboard."';
const CANCEL_GENERIC = 'Cancel screen shows "We couldn\'t stop this plan. Please try again."';
const MANDATE_LINK_FAILED = 'AutoPay authorise screen shows "We couldn\'t start AutoPay. Please try again."';
const MANDATE_BANK_UNUSABLE =
  'AutoPay authorise screen shows "We couldn\'t start AutoPay with the linked bank. Return to the SIP and check the bank account before retrying."';

export const INVEST_VARIANTS: EndpointVariants[] = [
  {
    module: 'Investing',
    method: 'GET',
    path: '/api/v1/wealth/funds',
    title: 'Fund list',
    variants: [
      {
        id: 'three-funds',
        label: 'Three active funds (200)',
        status: 200,
        body: [FUND_MULTI_ASSET, FUND_LIQUID, FUND_ELSS],
        expect: 'Create screen lists the three funds and preselects the first; daily SIP is offered only for Smart Basket and amounts follow each fund\'s limits and chips.',
      },
      {
        id: 'single-fund-no-daily',
        label: 'One fund without daily SIP, no max amount (200)',
        status: 200,
        body: [FUND_LIQUID],
        expect: 'Create screen shows only Sample Liquid Fund; daily mode shows "This fund does not support this investment option" and monthly/one-time have no upper limit (maxAmount 0).',
      },
      {
        id: 'monthly-no-dates',
        label: 'Monthly SIP with empty allowedDates (200)',
        status: 200,
        body: [
          {
            ...FUND_MULTI_ASSET,
            investmentLimits: {
              ...FUND_MULTI_ASSET.investmentLimits,
              sip: {
                ...FUND_MULTI_ASSET.investmentLimits.sip,
                monthly: { ...FUND_MULTI_ASSET.investmentLimits.sip.monthly, allowedDates: [] },
              },
            },
          },
        ],
        expect: 'Monthly mode is unsupported and shows "Monthly SIP is unavailable for this fund — it has no investment dates."; daily and one-time still work.',
      },
      {
        id: 'empty',
        label: 'No active funds (200 [])',
        status: 200,
        body: [],
        expect: 'Create screen shows "No funds yet" / "No funds are available right now." with a Refresh button.',
      },
      {
        id: 'scheme-plan-not-found',
        label: 'Fund scheme plan not found at partner (404)',
        status: 404,
        body: notFound('Fund scheme plan not found for ISIN: INF000TEST03'),
        expect: 'Create screen shows "Couldn\'t load funds" with "Check your connection and try again." and a Retry button.',
      },
      {
        id: 'isin-not-configured',
        label: 'isin query not a configured fund (400)',
        status: 400,
        body: badRequest('Fund with ISIN INF000TEST09 is not a configured fund'),
        expect: 'The app never sends isin; if forced, the create screen shows "Couldn\'t load funds" with a Retry button.',
      },
      {
        id: 'isin-not-active',
        label: 'isin query fund not active (400)',
        status: 400,
        body: badRequest('Fund with ISIN INF000TEST03 is not active or does not exist'),
        expect: 'The app never sends isin; if forced, the create screen shows "Couldn\'t load funds" with a Retry button.',
      },
      {
        id: 'force-sync-invalid',
        label: 'forceSync not a boolean (400)',
        status: 400,
        body: badRequest('Validation failed (boolean string is expected)'),
        expect: 'The app never sends forceSync; if forced, the create screen shows "Couldn\'t load funds" with a Retry button.',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'GET',
    path: '/api/v1/wealth/funds/:isin/details',
    title: 'Fund fact sheet (bodies are for INF000TEST01)',
    variants: [
      {
        id: 'full-with-nav',
        label: 'Full fact sheet with NAV (200)',
        status: 200,
        body: {
          isin: 'INF000TEST01',
          alias: 'Smart Basket',
          about: FACT_ABOUT,
          stats: [...FACT_STATS, NAV_STAT],
          details: [...FACT_DETAILS, NAV_DATE_DETAIL],
          manager: FACT_MANAGER,
          summary: FACT_SUMMARY,
          holdings: FACT_HOLDINGS,
          allocation: FACT_ALLOCATION,
          nav: 24.5631,
          navDate: '2026-10-09',
        },
        expect: 'Fund sheet shows summary, about, manager, stats with NAV ₹24.56, allocation, holdings and a "NAV as on 9 Oct 2026" detail row.',
      },
      {
        id: 'without-nav',
        label: 'Fact sheet before NAV sync, nav null (200)',
        status: 200,
        body: {
          isin: 'INF000TEST01',
          alias: 'Smart Basket',
          about: FACT_ABOUT,
          stats: FACT_STATS,
          details: FACT_DETAILS,
          manager: FACT_MANAGER,
          summary: FACT_SUMMARY,
          holdings: FACT_HOLDINGS,
          allocation: FACT_ALLOCATION,
          nav: null,
          navDate: null,
        },
        expect: 'Fund sheet renders fully but without any NAV stat or "NAV as on" row.',
      },
      {
        id: 'minimal-with-nav',
        label: 'Only required fields plus NAV rows (200)',
        status: 200,
        body: {
          isin: 'INF000TEST01',
          alias: 'Smart Basket',
          about: FACT_ABOUT,
          summary: FACT_SUMMARY,
          stats: [NAV_STAT],
          details: [NAV_DATE_DETAIL],
          nav: 24.5631,
          navDate: '2026-10-09',
        },
        expect: 'Fund sheet shows the summary, about text and NAV rows only; manager and holdings sections are not shown.',
      },
      {
        id: 'returns-unparseable',
        label: 'summary.returns not a percentage (200)',
        status: 200,
        body: {
          isin: 'INF000TEST01',
          alias: 'Smart Basket',
          about: FACT_ABOUT,
          stats: [...FACT_STATS, NAV_STAT],
          details: [...FACT_DETAILS, NAV_DATE_DETAIL],
          manager: FACT_MANAGER,
          summary: { ...FACT_SUMMARY, returns: 'Market-linked' },
          holdings: FACT_HOLDINGS,
          allocation: FACT_ALLOCATION,
          nav: 24.5631,
          navDate: '2026-10-09',
        },
        expect: 'Fund sheet renders; the return projection cannot read "Market-linked" and falls back to the "3 yr return" detail row (15.2%).',
      },
      {
        id: 'fund-not-found',
        label: 'FUND_NOT_FOUND (404)',
        status: 404,
        body: { error: 'FUND_NOT_FOUND' },
        expect: 'Fund screen shows "Fund unavailable" / "This fund is no longer offered, or has no details published." with no retry.',
      },
      {
        id: 'missing-about',
        label: 'Curated sheet missing about (200)',
        status: 200,
        body: {
          isin: 'INF000TEST01',
          alias: 'Smart Basket',
          stats: [...FACT_STATS, NAV_STAT],
          details: [...FACT_DETAILS, NAV_DATE_DETAIL],
          manager: FACT_MANAGER,
          summary: FACT_SUMMARY,
          holdings: FACT_HOLDINGS,
          allocation: FACT_ALLOCATION,
          nav: 24.5631,
          navDate: '2026-10-09',
        },
        expect: 'Fund screen shows "Couldn\'t load fund details" / "This fund’s details are incomplete. Try again shortly." with Retry.',
      },
      {
        id: 'missing-summary-fields',
        label: 'Curated sheet missing riskProfile and returns (200)',
        status: 200,
        body: {
          isin: 'INF000TEST01',
          alias: 'Smart Basket',
          about: FACT_ABOUT,
          stats: [...FACT_STATS, NAV_STAT],
          details: [...FACT_DETAILS, NAV_DATE_DETAIL],
          manager: FACT_MANAGER,
          summary: { title: 'Equity, debt and gold in one fund', category: 'Hybrid' },
          holdings: FACT_HOLDINGS,
          allocation: FACT_ALLOCATION,
          nav: 24.5631,
          navDate: '2026-10-09',
        },
        expect: 'Fund screen shows "Couldn\'t load fund details" / "This fund’s details are incomplete. Try again shortly." with Retry.',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'POST',
    path: '/api/v1/wealth/investment-order',
    title: 'Create or update investment order',
    variants: [
      {
        id: 'created-monthly-sip',
        label: 'Monthly SIP created (200)',
        status: 200,
        body: UPSERT_MONTHLY,
        expect: 'Create screen saves the draft and moves on to bank selection (or the next onboarding gate step).',
      },
      {
        id: 'created-daily-sip',
        label: 'Daily SIP created, startDate null (200)',
        status: 200,
        body: upsert({ amount: 251, frequency: 'daily', startDate: null, goal: 'Emergency fund' }),
        expect: 'Create screen saves the daily SIP and moves on to bank selection (or the next onboarding gate step).',
      },
      {
        id: 'created-lumpsum',
        label: 'One-time order created (200)',
        status: 200,
        body: upsert({ amount: 5000, frequency: null, systematic: false, startDate: null, goal: 'Wealth creation' }),
        expect: 'Create screen saves the one-time order and moves on to bank selection (or the next onboarding gate step).',
      },
      {
        id: 'updated-amount',
        label: 'Amount edited, amount as number (200)',
        status: 200,
        body: upsert({ amount: 3000 }),
        expect: 'The edit flow saves the new ₹3,000 amount and continues to bank selection.',
      },
      {
        id: 'updated-to-daily',
        label: 'Edited to daily SIP, startDate cleared (200)',
        status: 200,
        body: upsert({ amount: 251, frequency: 'daily', startDate: null }),
        expect: 'The edit flow saves the order as a daily SIP with no start date and continues to bank selection.',
      },
      {
        id: 'bank-linked-sip',
        label: 'Bank linked to SIP, amount as "2500.00" (200)',
        status: 200,
        body: upsert({ amount: '2500.00', bankId: BANK_ID }),
        expect: 'Bank select accepts the account (amount parsed from the decimal string) and the SIP moves on to AutoPay setup.',
      },
      {
        id: 'bank-linked-lumpsum',
        label: 'Bank linked to one-time order, amount as "5000.00" (200)',
        status: 200,
        body: upsert({
          amount: '5000.00',
          frequency: null,
          systematic: false,
          startDate: null,
          bankId: BANK_ID,
          goal: 'Wealth creation',
        }),
        expect: 'Bank select accepts the account and the one-time order skips AutoPay and goes to the compliance/readiness checks.',
      },
      {
        id: 'goal-updated',
        label: 'Goal edited, amount as "2500.00" (200)',
        status: 200,
        body: upsert({
          amount: '2500.00',
          bankId: BANK_ID,
          goal: 'Child education',
          goalTargetDate: '2036-06-30',
          goalTargetAmount: 2500000,
        }),
        expect: 'SIP details closes the goal editor and shows the new goal; the unchanged amount comes back as the string "2500.00".',
      },
      {
        id: 'bank-id-without-order',
        label: 'bankId sent without investmentOrderId (400)',
        status: 400,
        body: badRequest(
          'bankId can only be linked to an existing investment order; create the order first, then update with bankId',
        ),
        expect: `The app always sends investmentOrderId with bankId; if forced on bank select, it is treated as a rejected bank change. ${BANK_CHANGE_REJECTED}`,
      },
      {
        id: 'order-not-found',
        label: 'Order not found for user on update (404)',
        status: 404,
        body: notFound(ORDER_NOT_FOUND_FOR_USER),
        expect: 'Bank select shows "We couldn\'t select this account. Please retry."; the amount edit shows the save-failed copy and the goal editor its save-failed copy.',
      },
      {
        id: 'fund-not-active',
        label: 'Fund not active or missing (400)',
        status: 400,
        body: badRequest('Fund FND10000003 is not active or does not exist'),
        expect: CREATE_FAILED,
      },
      {
        id: 'amount-required',
        label: 'amount missing on create (400)',
        status: 400,
        body: badRequest('amount is required to create a investment order'),
        expect: CREATE_FAILED,
      },
      {
        id: 'lumpsum-with-frequency',
        label: 'frequency/startDate sent for one-time order (400)',
        status: 400,
        body: badRequest('frequency and startDate are not applicable to a lumpsum investment order'),
        expect: CREATE_FAILED,
      },
      {
        id: 'frequency-required',
        label: 'SIP without frequency (400)',
        status: 400,
        body: badRequest('frequency is required to create a systematic investment order'),
        expect: CREATE_FAILED,
      },
      {
        id: 'monthly-start-date-required',
        label: 'Monthly SIP without startDate (400)',
        status: 400,
        body: badRequest('startDate is required for monthly SIP orders'),
        expect: CREATE_FAILED,
      },
      {
        id: 'daily-start-date-forbidden',
        label: 'Daily SIP with startDate (400)',
        status: 400,
        body: badRequest('startDate must not be provided for daily SIP orders'),
        expect: CREATE_FAILED,
      },
      {
        id: 'start-date-invalid-calendar',
        label: 'startDate not a real date, e.g. 2026-02-30 (400)',
        status: 400,
        body: badRequest('startDate must be a valid calendar date'),
        expect: CREATE_FAILED,
      },
      {
        id: 'start-date-in-past',
        label: 'startDate before today IST (400)',
        status: 400,
        body: badRequest('startDate must be today or a future date'),
        expect: CREATE_FAILED,
      },
      {
        id: 'goal-date-invalid-calendar',
        label: 'goalTargetDate not a real date (400)',
        status: 400,
        body: badRequest('goalTargetDate must be a valid calendar date'),
        expect: GOAL_SAVE_FAILED,
      },
      {
        id: 'goal-date-in-past',
        label: 'goalTargetDate before today IST (400)',
        status: 400,
        body: badRequest('goalTargetDate must be today or a future date'),
        expect: GOAL_SAVE_FAILED,
      },
      {
        id: 'daily-not-supported',
        label: 'Fund does not support daily SIP (400)',
        status: 400,
        body: badRequest('This fund does not support daily SIP orders'),
        expect: CREATE_FAILED,
      },
      {
        id: 'monthly-not-supported',
        label: 'Fund does not support monthly SIP (400)',
        status: 400,
        body: badRequest('This fund does not support monthly SIP orders'),
        expect: CREATE_FAILED,
      },
      {
        id: 'lumpsum-not-supported',
        label: 'Fund does not support one-time orders (400)',
        status: 400,
        body: badRequest('This fund does not support lumpsum orders'),
        expect: CREATE_FAILED,
      },
      {
        id: 'amount-below-min',
        label: 'Amount below fund minimum (400)',
        status: 400,
        body: badRequest('amount must be at least 500 for this fund'),
        expect: `The app normally blocks this client-side; if reached, the create screen shows "Couldn't save your investment details. Tap Continue to retry."`,
      },
      {
        id: 'amount-above-max',
        label: 'Amount above fund maximum (400)',
        status: 400,
        body: badRequest('amount must not exceed 999999999 for this fund'),
        expect: `The app normally blocks this client-side; if reached, the create screen shows "Couldn't save your investment details. Tap Continue to retry."`,
      },
      {
        id: 'bank-change-locked',
        label: 'Bank change after mandate created (400)',
        status: 400,
        body: badRequest('Bank account cannot be changed after mandate creation'),
        expect: BANK_CHANGE_REJECTED,
      },
      {
        id: 'bank-not-found',
        label: 'Bank account not found for user (400)',
        status: 400,
        body: badRequest('Bank account not found for this user'),
        expect: BANK_CHANGE_REJECTED,
      },
      {
        id: 'bank-not-verified-pending',
        label: 'BANK_ACCOUNT_NOT_VERIFIED, still verifying (400)',
        status: 400,
        body: bankNotVerified(VERIFICATION_PENDING),
        expect: `Bank select refetches the accounts and shows "${PENDING_MESSAGE}"`,
      },
      {
        id: 'bank-not-verified-name-mismatch',
        label: 'BANK_ACCOUNT_NOT_VERIFIED, NAME_MATCH_FAILED (400)',
        status: 400,
        body: bankNotVerified(VERIFICATION_NAME_MATCH),
        expect: `Bank select refetches the accounts and shows "${NAME_MATCH_MESSAGE}"`,
      },
      {
        id: 'bank-not-verified-bank-rejected',
        label: 'BANK_ACCOUNT_NOT_VERIFIED, BANK_REJECTED (400)',
        status: 400,
        body: bankNotVerified(VERIFICATION_BANK_REJECTED),
        expect: `Bank select refetches the accounts and shows "${BANK_REJECTED_MESSAGE}"`,
      },
      {
        id: 'bank-not-verified-attempts-exceeded',
        label: 'BANK_ACCOUNT_NOT_VERIFIED, ATTEMPTS_EXCEEDED (400)',
        status: 400,
        body: bankNotVerified(VERIFICATION_ATTEMPTS_EXCEEDED),
        expect: `Bank select refetches the accounts and shows "${ATTEMPTS_EXCEEDED_MESSAGE}"`,
      },
      {
        id: 'validation-fund-id',
        label: 'fundId missing (422)',
        status: 422,
        body: unprocessable({ fundId: 'fundId must be a string, fundId should not be empty' }),
        expect: CREATE_FAILED,
      },
      {
        id: 'validation-frequency',
        label: 'frequency not monthly/daily (422)',
        status: 422,
        body: unprocessable({ frequency: 'frequency must be one of the following values: monthly, daily' }),
        expect: CREATE_FAILED,
      },
      {
        id: 'validation-amount',
        label: 'amount not a number (422)',
        status: 422,
        body: unprocessable({ amount: 'amount must be a number conforming to the specified constraints' }),
        expect: CREATE_FAILED,
      },
      {
        id: 'validation-start-date',
        label: 'startDate not YYYY-MM-DD (422)',
        status: 422,
        body: unprocessable({ startDate: 'startDate must be in YYYY-MM-DD format' }),
        expect: CREATE_FAILED,
      },
      {
        id: 'validation-goal-date',
        label: 'goalTargetDate not YYYY-MM-DD (422)',
        status: 422,
        body: unprocessable({ goalTargetDate: 'goalTargetDate must be in YYYY-MM-DD format' }),
        expect: GOAL_SAVE_FAILED,
      },
      {
        id: 'validation-goal-amount',
        label: 'goalTargetAmount below 1 (422)',
        status: 422,
        body: unprocessable({ goalTargetAmount: 'goalTargetAmount must not be less than 1' }),
        expect: GOAL_SAVE_FAILED,
      },
    ],
  },
  {
    module: 'Investing',
    method: 'GET',
    path: '/api/v1/wealth/investment-order',
    title: 'Investment order list',
    variants: [
      {
        id: 'empty',
        label: 'No orders (200)',
        status: 200,
        body: { data: [], total: 0, other: null, totalWithdrawableAmount: 0 },
        expect: 'Home and Grow show no investments (no dashboard-eligible SIP) and the create screen finds no same-day duplicate.',
      },
      {
        id: 'pending-setup',
        label: 'One SIP still in setup, bank_linked (200)',
        status: 200,
        body: { data: [LIST_ITEM], total: 1, other: null, totalWithdrawableAmount: 0 },
        expect: 'Home shows one SIP still being set up (processing, "Bank linked") with no value; a new SIP on the same IST day as createdAt triggers the duplicate-order warning.',
      },
      {
        id: 'placed-getting-invested',
        label: 'SIP placed, no money in yet (200)',
        status: 200,
        body: {
          data: [
            listItem({
              status: 'order_placed',
              orderState: 'getting_invested',
              activatedAt: '2026-10-10T05:42:18.000Z',
              nextInstallmentDate: '2026-10-15',
            }),
          ],
          total: 1,
          other: null,
          totalWithdrawableAmount: 0,
        },
        expect: 'Home shows the SIP as live ("Active") with no invested value yet and the next installment on 15 Oct.',
      },
      {
        id: 'active-with-value',
        label: 'Live SIP with units and an installment in transit (200)',
        status: 200,
        body: { data: [LIST_ACTIVE_SIP], total: 1, other: null, totalWithdrawableAmount: 5182.4 },
        expect: 'Home shows the live SIP with invested ₹7,500 and current ₹7,682.40; the ₹2,500 in transit is already included and not added twice.',
      },
      {
        id: 'cancelled-with-value',
        label: 'Cancelled SIP kept because it holds units (200)',
        status: 200,
        body: {
          data: [
            listItem({
              status: 'order_cancelled',
              investedAmount: 7500,
              currentValue: 7731.2,
              withdrawableAmount: 7731.2,
              orderState: 'stopped',
              createdAt: '2026-07-05T07:05:00.000Z',
              startDate: '2026-07-09',
              activatedAt: '2026-07-05T07:06:12.000Z',
              cancellation: { source: 'user', at: '2026-10-05T10:20:00.000Z', code: 'start_new_sip' },
              firstAllotmentAt: '2026-07-14T09:30:00.000Z',
            }),
          ],
          total: 1,
          other: null,
          totalWithdrawableAmount: 7731.2,
        },
        expect: 'The stopped SIP still shows its value but is not dashboard-eligible, so Home behaves as if there is no running SIP.',
      },
      {
        id: 'other-holdings',
        label: 'Live SIP plus unattributed folio value (200)',
        status: 200,
        body: {
          data: [LIST_ACTIVE_SIP],
          total: 1,
          other: { investedAmount: 10000, currentValue: 10450.75, withdrawableAmount: 10450.75 },
          totalWithdrawableAmount: 15633.15,
        },
        expect: 'The SIP renders as usual; the unattributed "other" value is parsed but no order card shows it.',
      },
      {
        id: 'mixed',
        label: 'SIP in setup, one-time getting invested, live SIP (200)',
        status: 200,
        body: {
          data: [
            listItem({ id: 'INV_ORD10000003' }),
            listItem({
              id: 'INV_ORD10000002',
              status: 'order_placed',
              sipAmount: 5000,
              frequency: null,
              systematic: false,
              goal: 'Wealth creation',
              investedAmount: 5000,
              currentValue: 5000,
              pendingInvestmentAmount: 5000,
              orderState: 'getting_invested',
              createdAt: '2026-10-10T04:10:00.000Z',
              startDate: '2026-10-10',
              activatedAt: '2026-10-10T04:18:31.000Z',
              firstAllotmentAt: '2026-10-13T04:30:00.000Z',
            }),
            LIST_ACTIVE_SIP,
          ],
          total: 3,
          other: null,
          totalWithdrawableAmount: 5182.4,
        },
        expect: 'Home lists three orders newest first: a SIP in setup, a one-time order getting invested (₹5,000 in transit) and a live SIP with value.',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'GET',
    path: '/api/v1/wealth/investment-order/cancellation-reasons',
    title: 'SIP cancellation reasons',
    variants: [
      {
        id: 'reasons',
        label: 'Five reasons, 255-char custom text (200)',
        status: 200,
        body: {
          reasons: [
            { code: 'amount_not_available', label: 'I need money for other things', requiresCustomReason: false },
            { code: 'start_new_sip', label: 'I want to start a new SIP', requiresCustomReason: false },
            {
              code: 'investment_or_withdrawal_delay',
              label: 'It takes too long to invest or withdraw my money',
              requiresCustomReason: false,
            },
            { code: 'app_or_trust_issue', label: 'App issue or trust issue', requiresCustomReason: false },
            { code: 'custom_reason', label: 'Other', allowsCustomReason: true, requiresCustomReason: false },
          ],
          customReasonMaxLength: 255,
        },
        expect: 'Cancel reason screen lists the five reasons; "Other" opens an optional free-text box capped at 255 characters.',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'GET',
    path: '/api/v1/wealth/investment-order/:id',
    title: 'Investment order details (polled)',
    variants: [
      {
        id: 'amount-selected',
        label: 'SIP amount_selected, no bank (200)',
        status: 200,
        body: sipOrder({}),
        expect: 'SIP details shows step 1 "Add a bank account" with an Add bank account CTA to bank selection.',
      },
      {
        id: 'bank-linked-sip',
        label: 'SIP bank_linked (200)',
        status: 200,
        body: sipOrder({ status: 'bank_linked', bankId: BANK_ID }),
        expect: 'SIP details reads the mandate: with none (404) it shows "Approve auto-debit", with CREATED/SUBMITTED "Waiting for bank approval".',
      },
      {
        id: 'bank-linked-lumpsum',
        label: 'One-time order bank_linked (200)',
        status: 200,
        body: lumpsumOrder({}),
        expect: 'One-time order details skips AutoPay and shows the verification step ("Finish verification" or "Resolving next step").',
      },
      {
        id: 'mandate-pending',
        label: 'SIP mandate_pending (200)',
        status: 200,
        body: sipOrder({ status: 'mandate_pending', bankId: BANK_ID }),
        expect: 'SIP details shows "Waiting for bank approval" with a Check mandate CTA.',
      },
      {
        id: 'consent-pending',
        label: 'SIP consent_pending after AutoPay approval (200)',
        status: 200,
        body: sipOrder({ status: 'consent_pending', bankId: BANK_ID }),
        expect: 'SIP details shows "Finish verification" (Finish setup) and the consent screen can send the OTP.',
      },
      {
        id: 'consent-verified-sip',
        label: 'SIP consent_verified, placement pending (200)',
        status: 200,
        body: sipOrder({ status: 'consent_verified', bankId: BANK_ID, nextInstallmentDate: '2026-10-15' }),
        expect: 'The post-consent watch keeps polling; after ~120 s it shows "Still setting up" with Check again, and details shows "Activating".',
      },
      {
        id: 'consent-verified-lumpsum',
        label: 'One-time consent_verified (200)',
        status: 200,
        body: lumpsumOrder({ status: 'consent_verified' }),
        expect: 'Details shows "Getting payment ready" with Continue to payment, and the payment screen treats the order as payable.',
      },
      {
        id: 'awaiting-kyc-sip',
        label: 'SIP awaiting_kyc_approval, getting_invested (200)',
        status: 200,
        body: sipOrder({ status: 'awaiting_kyc_approval', bankId: BANK_ID, orderState: 'getting_invested' }),
        expect: 'Success screen shows "SIP confirmed" with "We\'ll start this SIP once your KYC is approved."; details shows "Waiting for KYC approval".',
      },
      {
        id: 'awaiting-kyc-lumpsum',
        label: 'One-time awaiting_kyc_approval (200)',
        status: 200,
        body: lumpsumOrder({ status: 'awaiting_kyc_approval', orderState: 'getting_invested' }),
        expect: 'Success screen shows "Investment confirmed" with "Once your KYC is approved, return to this order from Home to complete payment."',
      },
      {
        id: 'payment-pending',
        label: 'One-time payment_pending (200)',
        status: 200,
        body: lumpsumOrder({ status: 'payment_pending' }),
        expect: 'Consent/success screen routes to the payment screen ("Complete your payment"); details shows a Complete payment CTA.',
      },
      {
        id: 'placed-getting-invested',
        label: 'SIP order_placed, getting_invested, nothing debited (200)',
        status: 200,
        body: sipOrder(SIP_PLACED),
        expect: 'Success screen shows the SIP summary and timeline (order placed, units expected) and opens the rating drawer after 2 s.',
      },
      {
        id: 'placed-daily-sip',
        label: 'Daily SIP order_placed, first debit tomorrow (200)',
        status: 200,
        body: sipOrder({
          ...SIP_PLACED,
          startDate: '2026-10-11',
          amount: 251,
          frequency: 'daily',
          nextInstallmentDate: '2026-10-11',
          goal: 'Emergency fund',
        }),
        expect: 'Success screen shows a daily SIP whose first payment date is 11 Oct (tomorrow) and opens the rating drawer.',
      },
      {
        id: 'placed-pending-investment',
        label: 'SIP placed, first installment in transit (200)',
        status: 200,
        body: sipOrder({
          ...SIP_PLACED,
          startDate: '2026-10-09',
          activatedAt: '2026-10-01T06:16:40.000Z',
          nextInstallmentDate: '2026-11-09',
          investedAmount: 2500,
          currentValue: 2500,
          pendingInvestmentAmount: 2500,
          firstAllotmentAt: '2026-10-13T04:30:00.000Z',
          pendingInvestments: [sipPendingRow],
        }),
        expect: 'Details shows ₹2,500 getting invested with units expected 13 Oct; the timeline marks the first investment done.',
      },
      {
        id: 'placed-active',
        label: 'SIP order_placed, active with units (200)',
        status: 200,
        body: sipOrder(SIP_ALLOTTED),
        expect: 'Details shows the SIP live with invested ₹5,000 and current ₹5,182.40, and the timeline is complete.',
      },
      {
        id: 'placed-already-rated',
        label: 'SIP order_placed, already rated 4 (200)',
        status: 200,
        body: sipOrder({
          ...SIP_PLACED,
          rating: 4,
          ratingComment: 'Mandate step was slow',
          ratedAt: '2026-10-10T05:45:03.000Z',
        }),
        expect: 'Same as a freshly placed SIP but the rating drawer never opens.',
      },
      {
        id: 'placed-lumpsum-getting-invested',
        label: 'One-time paid, order_placed, units expected (200)',
        status: 200,
        body: lumpsumOrder({
          startDate: '2026-10-10',
          activatedAt: '2026-10-10T05:48:31.000Z',
          unitsAllocationDate: '2026-10-13T04:30:00.000Z',
          status: 'order_placed',
          investedAmount: 5000,
          currentValue: 5000,
          pendingInvestmentAmount: 5000,
          firstAllotmentAt: '2026-10-13T04:30:00.000Z',
          orderState: 'getting_invested',
          pendingInvestments: [lumpsumPendingRow],
        }),
        expect: 'Payment screen resolves to paid and replaces to order-live, which shows "Order placed" with units expected 13 Oct.',
      },
      {
        id: 'placed-lumpsum-active',
        label: 'One-time order_placed, units allotted (200)',
        status: 200,
        body: lumpsumOrder({
          startDate: '2026-09-14',
          activatedAt: '2026-09-14T06:20:11.000Z',
          unitsAllocationDate: '2026-09-16T09:30:00.000Z',
          status: 'order_placed',
          investedAmount: 5000,
          currentValue: 5182.4,
          firstAllotmentAt: '2026-09-16T09:30:00.000Z',
          orderState: 'active',
        }),
        expect: 'One-time order shows "Order placed" with units allotted on 16 Sep and current value ₹5,182.40.',
      },
      {
        id: 'failed-sip',
        label: 'SIP order_failed, under_review (200)',
        status: 200,
        body: sipOrder({ status: 'order_failed', bankId: BANK_ID, orderState: 'under_review' }),
        expect: 'Outcome is failed: the app shows "Oops! Order failed" with Start a new SIP; details shows "SIP failed".',
      },
      {
        id: 'failed-lumpsum',
        label: 'One-time order_failed, needs_you (200)',
        status: 200,
        body: lumpsumOrder({ status: 'order_failed' }),
        expect: 'Payment screen leaves for order-failed ("Oops! Order failed"), or shows "Payment taken, order not placed" if payment-status is SUCCESS.',
      },
      {
        id: 'failed-lumpsum-refund-pending',
        label: 'One-time order_failed after debit, refund pending (200)',
        status: 200,
        body: lumpsumOrder({
          startDate: '2026-10-10',
          activatedAt: '2026-10-10T05:48:31.000Z',
          status: 'order_failed',
          refundPendingAmount: 5000,
          refundPendingPayments: [
            {
              ...lumpsumPendingRow,
              expectedAllotmentAt: null,
              failedOn: '2026-10-10T09:15:00.000Z',
              failureReason: 'The fund house did not receive the payment',
            },
          ],
        }),
        expect: 'With payment-status SUCCESS the payment screen shows "Payment taken, order not placed"; the refund-pending row is parsed but not shown.',
      },
      {
        id: 'cancelled-by-user',
        label: 'SIP order_cancelled by user (200)',
        status: 200,
        body: sipOrder({
          ...SIP_ALLOTTED,
          nextInstallmentDate: null,
          status: 'order_cancelled',
          cancellation: { source: 'user', at: '2026-10-10T06:05:44.000Z', code: 'start_new_sip' },
          orderState: 'stopped',
        }),
        expect: 'The app shows "Order cancelled" on order-failed and "SIP cancelled" with Start a new SIP on details.',
      },
      {
        id: 'cancelled-by-bank',
        label: 'SIP order_cancelled, mandate died at bank (200)',
        status: 200,
        body: sipOrder({
          ...SIP_ALLOTTED,
          status: 'order_cancelled',
          cancellation: { source: 'bank', at: '2026-10-08T02:00:00.000Z', code: null },
          orderState: 'stopped',
        }),
        expect: 'Shown as cancelled ("SIP cancelled"); nextInstallmentDate can still be set because this route does not gate it on the dead mandate.',
      },
      {
        id: 'cancelled-by-plan',
        label: 'SIP order_cancelled by partner plan (200)',
        status: 200,
        body: sipOrder({
          ...SIP_ALLOTTED,
          nextInstallmentDate: null,
          status: 'order_cancelled',
          cancellation: { source: 'plan', at: '2026-10-07T11:20:00.000Z', code: null },
          orderState: 'stopped',
        }),
        expect: 'Shown as cancelled ("SIP cancelled") on details and "Order cancelled" on order-failed.',
      },
      {
        id: 'payment-expired-legacy',
        label: 'Legacy one-time payment_expired (200)',
        status: 200,
        body: lumpsumOrder({ status: 'payment_expired' }),
        expect: 'Payment screen shows "This order is no longer open"; details shows "Payment window closed" with Start a new investment.',
      },
      {
        id: 'legacy-order-active',
        label: 'Legacy SIP order_active, orderState null (200)',
        status: 200,
        body: sipOrder({
          startDate: '2025-04-05',
          activatedAt: '2025-04-01T09:00:00.000Z',
          status: 'order_active',
          bankId: BANK_ID,
          investedAmount: 45000,
          currentValue: 52310.75,
          orderState: null,
        }),
        expect: 'Treated as live (label "Active", Cancel offered) although the details stage card falls back to "In progress".',
      },
      {
        id: 'legacy-order-paused',
        label: 'Legacy SIP order_paused, orderState null (200)',
        status: 200,
        body: sipOrder({
          startDate: '2025-04-05',
          activatedAt: '2025-04-01T09:00:00.000Z',
          status: 'order_paused',
          bankId: BANK_ID,
          investedAmount: 45000,
          currentValue: 52310.75,
          orderState: null,
        }),
        expect: 'Treated as live with the label "Paused"; no Cancel CTA is offered.',
      },
      {
        id: 'not-found',
        label: 'Not found, discarded or mandate-rejected (404)',
        status: 404,
        body: notFound('Investment order not found for user'),
        expect: 'Payment screen shows "We couldn\'t find this order", AutoPay screens treat the order as closed (order-failed), and the post-consent watch shows "Couldn\'t confirm your investment".',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'POST',
    path: '/api/v1/wealth/investment-order/:id/cancel',
    title: 'Cancel SIP',
    variants: [
      {
        id: 'cancelled',
        label: 'SIP cancelled (200)',
        status: 200,
        body: { success: true, message: 'Investment order cancelled successfully' },
        expect: 'Cancel screen shows the SIP-cancelled confirmation with Go home and the order is refetched as order_cancelled.',
      },
      {
        id: 'order-not-found',
        label: 'Order not found for user (404)',
        status: 404,
        body: notFound('Investment order not found for user'),
        expect: CANCEL_404,
      },
      {
        id: 'lumpsum',
        label: 'One-time order cannot be cancelled (400)',
        status: 400,
        body: badRequest('A lumpsum investment order cannot be cancelled'),
        expect: CANCEL_400,
      },
      {
        id: 'wrong-status',
        label: 'Not order_placed, e.g. consent_verified (400)',
        status: 400,
        body: badRequest('Investment order cannot be cancelled in status: consent_verified'),
        expect: CANCEL_400,
      },
      {
        id: 'already-cancelled',
        label: 'Already order_cancelled (400)',
        status: 400,
        body: badRequest('Investment order cannot be cancelled in status: order_cancelled'),
        expect: CANCEL_400,
      },
      {
        id: 'plan-not-found',
        label: 'No running purchase plan (404)',
        status: 404,
        body: notFound('Purchase plan not found for investment order'),
        expect: CANCEL_404,
      },
      {
        id: 'validation-code',
        label: 'Unknown cancellationCode (422)',
        status: 422,
        body: unprocessable({ cancellationCode: `cancellationCode must be one of the following values: ${CANCELLATION_CODES}` }),
        expect: CANCEL_GENERIC,
      },
      {
        id: 'validation-custom-reason',
        label: 'customReason has no letter or number (422)',
        status: 422,
        body: unprocessable({ customReason: 'customReason must contain at least one letter or number' }),
        expect: CANCEL_GENERIC,
      },
    ],
  },
  {
    module: 'Investing',
    method: 'POST',
    path: '/api/v1/wealth/investment-order/:id/discard',
    title: 'Discard pending order (Cancel setup)',
    variants: [
      {
        id: 'discarded',
        label: 'Order discarded (200)',
        status: 200,
        body: { success: true, message: 'Investment order discarded' },
        expect: 'SIP details closes the sheet, clears the draft and returns Home; the order disappears from the list.',
      },
      {
        id: 'not-found',
        label: 'Order not found (404)',
        status: 404,
        body: notFound('Investment order not found'),
        expect: 'SIP details shows "Could not cancel setup. Please try again." in the sheet.',
      },
      {
        id: 'not-pending',
        label: 'Not a pending order (400)',
        status: 400,
        body: badRequest('Only pending orders can be discarded'),
        expect: 'SIP details shows "Could not cancel setup. Please try again." in the sheet.',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'POST',
    path: '/api/v1/wealth/investment-order/:id/rating',
    title: 'Rate order flow',
    variants: [
      {
        id: 'rated-with-comment',
        label: 'Rating 4 with comment saved (200)',
        status: 200,
        body: {
          investmentOrderId: ORDER_ID,
          rating: 4,
          ratingComment: 'Mandate step was slow',
          ratedAt: '2026-10-10T05:45:03.000Z',
        },
        expect: 'Rating drawer closes with a success haptic and the cached order is marked rated.',
      },
      {
        id: 'rated-without-comment',
        label: 'Rating 5 without comment saved (200)',
        status: 200,
        body: { investmentOrderId: ORDER_ID, rating: 5, ratingComment: null, ratedAt: '2026-10-10T05:45:03.000Z' },
        expect: 'Rating drawer closes with a success haptic and the cached order is marked rated.',
      },
      {
        id: 'already-rated',
        label: 'Already rated (400)',
        status: 400,
        body: badRequest('Investment order has already been rated'),
        expect: 'Rating drawer stays open and shows "Something went wrong. Please try again."',
      },
      {
        id: 'not-found',
        label: 'Order not found for user (404)',
        status: 404,
        body: notFound('Investment order not found for user'),
        expect: 'Rating drawer stays open and shows "Something went wrong. Please try again."',
      },
      {
        id: 'validation-rating',
        label: 'Rating above 5 (422)',
        status: 422,
        body: unprocessable({ rating: 'rating must not be greater than 5' }),
        expect: 'Rating drawer stays open and shows "Something went wrong. Please try again."',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'POST',
    path: '/api/v1/wealth/investment-order/:id/consent/otp-trigger',
    title: 'Send consent OTP',
    variants: [
      {
        id: 'sent',
        label: 'OTP sent with requestId (200)',
        status: 200,
        body: { success: true, requestId: REQUEST_ID },
        expect: 'Consent screen shows the 6-digit OTP input with a 30 s resend timer.',
      },
      {
        id: 'order-not-found',
        label: 'Order not found for user (404)',
        status: 404,
        body: notFound(ORDER_NOT_FOUND_FOR_USER),
        expect: 'Consent screen shows "We couldn\'t send the OTP. Please retry."',
      },
      {
        id: 'consent-already-verified',
        label: 'Consent already verified (400)',
        status: 400,
        body: badRequest('Consent already verified'),
        expect: 'Consent screen treats consent as done and moves on to the order-outcome watch.',
      },
      {
        id: 'not-awaiting-consent',
        label: 'Order is not awaiting consent (400)',
        status: 400,
        body: badRequest('Order is not awaiting consent'),
        expect: 'Consent screen shows "Your mandate approval is still being confirmed. We\'ll be able to send the code once it completes — please try again shortly."',
      },
      {
        id: 'otp-rate-limit',
        label: 'OTP_RATE_LIMIT_EXCEEDED, 5 OTPs in 10 min (400)',
        status: 400,
        body: { error: 'OTP_RATE_LIMIT_EXCEEDED', message: 'Too many OTP requests. Please try again later.' },
        expect: 'Consent screen shows "Too many requests. Please wait a moment and try again."',
      },
      {
        id: 'otp-delivery-failed',
        label: 'OTP_DELIVERY_FAILED, SMS not sent (400)',
        status: 400,
        body: { error: 'OTP_DELIVERY_FAILED', message: 'Failed to send OTP' },
        expect: 'Consent screen shows "Could not send the code. Please try again."',
      },
      {
        id: 'validation-order-id',
        label: 'investmentOrderId missing from body (422)',
        status: 422,
        body: unprocessable({
          investmentOrderId: 'investmentOrderId should not be empty, investmentOrderId must be a string',
        }),
        expect: 'Consent screen shows "We couldn\'t send the OTP. Please retry."',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'POST',
    path: '/api/v1/wealth/investment-order/:id/consent/verify',
    title: 'Verify consent OTP',
    variants: [
      {
        id: 'verified',
        label: 'Consent verified (200)',
        status: 200,
        body: { success: true },
        expect: 'Consent completes and the app polls the order (consent_verified, then placed, held or payment_pending).',
      },
      {
        id: 'invalid-otp',
        label: 'Wrong code, INVALID_OTP (400)',
        status: 400,
        body: { error: 'INVALID_OTP', message: 'Invalid OTP' },
        expect: 'OTP is cleared and "Incorrect code: Double-check the SMS and re-enter." shows; the 5th wrong try locks with "Too many wrong tries. Request a new code."',
      },
      {
        id: 'otp-already-used',
        label: 'OTP_ALREADY_USED (400)',
        status: 400,
        body: { error: 'OTP_ALREADY_USED', message: 'OTP already used' },
        expect: 'OTP is cleared and "This code was already used. Request a fresh one." shows.',
      },
      {
        id: 'otp-max-attempts',
        label: 'OTP_MAX_ATTEMPTS_EXCEEDED, 5 wrong tries (400)',
        status: 400,
        body: {
          error: 'OTP_MAX_ATTEMPTS_EXCEEDED',
          message: 'Maximum verification attempts exceeded. Please request a new OTP.',
        },
        expect: 'OTP input locks with "Too many wrong tries. Request a new code."',
      },
      {
        id: 'otp-expired',
        label: 'OTP_EXPIRED, over 10 min or superseded (400)',
        status: 400,
        body: { error: 'OTP_EXPIRED', message: 'OTP has expired' },
        expect: 'OTP is cleared and "Code expired. Tap resend below to get a fresh one." shows.',
      },
      {
        id: 'consent-already-verified',
        label: 'Consent already verified (400)',
        status: 400,
        body: badRequest('Consent already verified'),
        expect: 'Treated as success: the app moves on to the order-outcome watch.',
      },
      {
        id: 'order-not-found',
        label: 'Order not found for user (404)',
        status: 404,
        body: notFound(ORDER_NOT_FOUND_FOR_USER),
        expect: 'OTP is cleared and "Something went wrong. Please try again." shows under the input.',
      },
      {
        id: 'validation-request-id',
        label: 'requestId not a UUID (422)',
        status: 422,
        body: unprocessable({ requestId: 'requestId must be a UUID' }),
        expect: 'OTP is cleared and "Something went wrong. Please try again." shows under the input.',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'GET',
    path: '/api/v1/wealth/investment-order/:id/payment-url',
    title: 'One-time payment checkout link',
    variants: [
      {
        id: 'checkout-https',
        label: 'https checkoutUrl (200)',
        status: 200,
        body: { checkoutUrl: 'https://pay.example-partner.test/api/pg/payments/checkout?txnId=TXN10000001' },
        expect: 'Pay opens the checkout in the in-app WebView; completion is caught on the blinkmoney.in /wealth/sip/payment-status redirect.',
      },
      {
        id: 'checkout-http',
        label: 'http checkoutUrl (200)',
        status: 200,
        body: { checkoutUrl: 'http://pay.example-partner.test/api/pg/payments/checkout?txnId=TXN10000001' },
        expect: 'Checkout opens in the system browser; completion relies on returning to the app and polling.',
      },
      {
        id: 'checkout-null',
        label: 'checkoutUrl null (200)',
        status: 200,
        body: { checkoutUrl: null },
        expect: 'Payment screen shows "We couldn\'t get a payment link. Please try again." with a retry.',
      },
      {
        id: 'payment-in-progress',
        label: 'Payment already in progress (400)',
        status: 400,
        body: badRequest('A payment is already in progress for this investment order'),
        expect: 'Payment screen shows "A payment is already in progress for this order. We\'re checking where it stands — please don\'t pay again." and keeps polling.',
      },
      {
        id: 'monthly-sip',
        label: 'Monthly SIP cannot be paid by link (400)',
        status: 400,
        body: badRequest('Url can not be generated for monthly sip'),
        expect: 'Payment screen shows "This is a recurring SIP — it doesn\'t take a one-time payment." with View my investments.',
      },
      {
        id: 'bank-missing',
        label: 'No bank on the order (400)',
        status: 400,
        body: badRequest('Bank not attached to the investment order id'),
        expect: 'Payment screen shows "No bank account is attached to this order. Add one from the order before paying." with Choose bank account.',
      },
      {
        id: 'status-consent-verified',
        label: 'Placement refused, status consent_verified (400)',
        status: 400,
        body: badRequest('Investment order cannot be processed in status: consent_verified'),
        expect: 'Payment screen shows "We\'re placing your order" and turns into "Your order is still being placed" after 90 s.',
      },
      {
        id: 'status-consent-pending',
        label: 'Status consent_pending (400)',
        status: 400,
        body: badRequest('Investment order cannot be processed in status: consent_pending'),
        expect: PAYMENT_ORDER_STATE,
      },
      {
        id: 'status-awaiting-kyc',
        label: 'Status awaiting_kyc_approval (400)',
        status: 400,
        body: badRequest('Investment order cannot be processed in status: awaiting_kyc_approval'),
        expect: PAYMENT_ORDER_STATE,
      },
      {
        id: 'status-order-placed',
        label: 'Status order_placed, already paid (400)',
        status: 400,
        body: badRequest('Investment order cannot be processed in status: order_placed'),
        expect: PAYMENT_ORDER_STATE,
      },
      {
        id: 'status-order-failed',
        label: 'Status order_failed (400)',
        status: 400,
        body: badRequest('Investment order cannot be processed in status: order_failed'),
        expect: PAYMENT_ORDER_STATE,
      },
      {
        id: 'status-payment-expired',
        label: 'Status payment_expired (400)',
        status: 400,
        body: badRequest('Investment order cannot be processed in status: payment_expired'),
        expect: PAYMENT_ORDER_STATE,
      },
      {
        id: 'purchase-under-review',
        label: 'Purchase not ready, state under_review (400)',
        status: 400,
        body: badRequest('Order is not ready for payment yet, state: under_review'),
        expect: PAYMENT_PROVIDER,
      },
      {
        id: 'purchase-failed',
        label: 'Purchase not payable, state failed (400)',
        status: 400,
        body: badRequest('Order is not ready for payment yet, state: failed'),
        expect: PAYMENT_PROVIDER,
      },
      {
        id: 'partner-error',
        label: 'Payment partner rejected creation (400)',
        status: 400,
        body: badRequest('Bad Request Exception'),
        expect: PAYMENT_PROVIDER,
      },
      {
        id: 'order-not-found',
        label: 'Investment order not found (404)',
        status: 404,
        body: notFound('Investment order not found'),
        expect: 'Payment screen shows "This order is no longer available. Start a new investment to invest." with View my investments.',
      },
      {
        id: 'purchase-not-found',
        label: 'Purchase not found (404)',
        status: 404,
        body: notFound('Purchase not found for this investment order'),
        expect: 'Payment screen shows "This order isn\'t complete on our side yet. Contact us before paying for it." with Contact support.',
      },
      {
        id: 'payment-not-creatable',
        label: 'No AMC order id, payment can not be created (404)',
        status: 404,
        body: notFound('Payment can not be created for this order'),
        expect: 'Payment screen shows "This fund can\'t take a payment for this order right now. Contact us and we\'ll sort it out." with Contact support.',
      },
      {
        id: 'partner-bank-not-found',
        label: 'Partner bank account missing (404)',
        status: 404,
        body: notFound('FP bank account not found for this investment order'),
        expect: 'Payment screen shows "We couldn\'t start the payment with the linked bank. Check the bank account on this order before retrying." with Choose bank account.',
      },
      {
        id: 'daily-plan-not-found',
        label: 'Daily SIP has no valid purchase plan (404)',
        status: 404,
        body: notFound('Purchase plan of valid state do not exist for this investment order id'),
        expect: PAYMENT_PROVIDER,
      },
      {
        id: 'daily-installment-missing',
        label: 'Daily SIP first installment missing (404)',
        status: 404,
        body: notFound('Payment redirect url can not be generated'),
        expect: PAYMENT_PROVIDER,
      },
      {
        id: 'investment-account-missing',
        label: 'Investment account not found (404)',
        status: 404,
        body: notFound('Investment account not found'),
        expect: PAYMENT_PROVIDER,
      },
      {
        id: 'user-not-found',
        label: 'User record missing (404)',
        status: 404,
        body: notFound(`User with ID ${USER_ID} not found`),
        expect: PAYMENT_PROVIDER,
      },
    ],
  },
  {
    module: 'Investing',
    method: 'GET',
    path: '/api/v1/wealth/investment-order/:id/payment-status',
    title: 'One-time payment status',
    variants: [
      {
        id: 'created',
        label: 'Payment CREATED (200)',
        status: 200,
        body: { status: 'CREATED' },
        expect: 'Payment screen is ready ("Pay to complete your investment") and prefetches the checkout link.',
      },
      {
        id: 'pending',
        label: 'Payment PENDING (200)',
        status: 200,
        body: { status: 'PENDING' },
        expect: 'Payment screen is ready to pay; right after a UPI app handoff it shows "Check your UPI app" for up to 30 min.',
      },
      {
        id: 'initiated',
        label: 'Payment INITIATED (200)',
        status: 200,
        body: { status: 'INITIATED' },
        expect: 'Payment screen shows "Your bank is processing this" with "Don\'t pay again", then "Still with your bank" after 90 s.',
      },
      {
        id: 'approved',
        label: 'Payment APPROVED (200)',
        status: 200,
        body: { status: 'APPROVED' },
        expect: 'Payment screen shows "Your bank is processing this" with "Don\'t pay again", then "Still with your bank" after 90 s.',
      },
      {
        id: 'success',
        label: 'Payment SUCCESS (200)',
        status: 200,
        body: { status: 'SUCCESS' },
        expect: 'Payment screen shows "Payment received" while the order is payment_pending, then replaces to order-live once the order is placed.',
      },
      {
        id: 'failed',
        label: 'Payment FAILED, order stays payment_pending (200)',
        status: 200,
        body: { status: 'FAILED' },
        expect: 'Payment screen shows "This payment didn\'t complete" with a retry that fetches a new checkout link.',
      },
      {
        id: 'order-not-found',
        label: 'Investment order not found (404)',
        status: 404,
        body: notFound('Investment order not found'),
        expect: 'If the order read has not landed yet the screen shows "We couldn\'t find this order"; otherwise this 404 is ignored.',
      },
      {
        id: 'no-payment',
        label: 'No Payment exist yet (404)',
        status: 404,
        body: notFound('No Payment exist'),
        expect: 'Treated as no attempt yet: the payment screen is ready to pay and prefetches the checkout link.',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'GET',
    path: '/api/v1/wealth/investment-order/:id/mandate/url',
    title: 'AutoPay mandate authorisation link',
    variants: [
      {
        id: 'url-https',
        label: 'https mandate url (200)',
        status: 200,
        body: { url: 'https://pay.example-partner.test/emandate/auth/tok_5d0c9b2a' },
        expect: 'AutoPay authorise opens the bank page in the in-app WebView; completion is caught on the blinkmoney.in verify-mandate redirect.',
      },
      {
        id: 'url-http',
        label: 'http mandate url (200)',
        status: 200,
        body: { url: 'http://pay.example-partner.test/emandate/auth/tok_5d0c9b2a' },
        expect: 'AutoPay page is handed to the system browser through the external-link screen.',
      },
      {
        id: 'url-null',
        label: 'url null (200)',
        status: 200,
        body: { url: null },
        expect: 'AutoPay authorise shows "Your bank\'s authorisation page couldn\'t be opened. Please try again — we\'ll request a fresh link." with Get a new link.',
      },
      {
        id: 'lumpsum',
        label: 'Mandate not required for one-time order (400)',
        status: 400,
        body: badRequest('Mandate is not required for a lumpsum investment order'),
        expect: MANDATE_LINK_FAILED,
      },
      {
        id: 'order-not-found',
        label: 'Order not found for user (404)',
        status: 404,
        body: notFound(ORDER_NOT_FOUND_FOR_USER),
        expect: MANDATE_BANK_UNUSABLE,
      },
      {
        id: 'bank-id-missing',
        label: 'No bank on the order (404)',
        status: 404,
        body: notFound('Bank id not found for this investment order'),
        expect: MANDATE_BANK_UNUSABLE,
      },
      {
        id: 'bank-not-found',
        label: 'Bank account not found for user (400)',
        status: 400,
        body: badRequest('Bank account not found for this user'),
        expect: MANDATE_LINK_FAILED,
      },
      {
        id: 'bank-not-verified-pending',
        label: 'BANK_ACCOUNT_NOT_VERIFIED, still verifying (400)',
        status: 400,
        body: bankNotVerified(VERIFICATION_PENDING),
        expect: `AutoPay authorise shows "${PENDING_MESSAGE}"`,
      },
      {
        id: 'bank-not-verified-name-mismatch',
        label: 'BANK_ACCOUNT_NOT_VERIFIED, NAME_MATCH_FAILED (400)',
        status: 400,
        body: bankNotVerified(VERIFICATION_NAME_MATCH),
        expect: `AutoPay authorise shows "${NAME_MATCH_MESSAGE}"`,
      },
      {
        id: 'bank-not-verified-bank-rejected',
        label: 'BANK_ACCOUNT_NOT_VERIFIED, BANK_REJECTED (400)',
        status: 400,
        body: bankNotVerified(VERIFICATION_BANK_REJECTED),
        expect: `AutoPay authorise shows "${BANK_REJECTED_MESSAGE}"`,
      },
      {
        id: 'bank-not-verified-attempts-exceeded',
        label: 'BANK_ACCOUNT_NOT_VERIFIED, ATTEMPTS_EXCEEDED (400)',
        status: 400,
        body: bankNotVerified(VERIFICATION_ATTEMPTS_EXCEEDED),
        expect: `AutoPay authorise shows "${ATTEMPTS_EXCEEDED_MESSAGE}"`,
      },
      {
        id: 'partner-bank-old-id-missing',
        label: 'Partner bank old id missing (404)',
        status: 404,
        body: notFound('FP old ID not found for bank account. Cannot create mandate.'),
        expect: MANDATE_BANK_UNUSABLE,
      },
      {
        id: 'mandate-already-approved',
        label: 'Mandate already approved (409)',
        status: 409,
        body: conflict('Mandate already approved for this investment order'),
        expect: 'AutoPay authorise shows "AutoPay is already in progress for this SIP. Continue the existing bank authorisation."',
      },
    ],
  },
  {
    module: 'Investing',
    method: 'GET',
    path: '/api/v1/wealth/investment-order/:id/mandate/status',
    title: 'AutoPay mandate status',
    variants: [
      {
        id: 'not-found',
        label: 'No mandate yet (404)',
        status: 404,
        body: notFound('mandate not found'),
        expect: 'AutoPay screen is idle with the Set up AutoPay CTA; SIP details shows "Approve auto-debit".',
      },
      {
        id: 'created',
        label: 'Mandate CREATED (200)',
        status: 200,
        body: { status: 'CREATED', failureReason: null },
        expect: 'AutoPay screen waits ("Waiting for bank approval") and polls every 4 s; it shows the stalled state after 10 minutes.',
      },
      {
        id: 'submitted',
        label: 'Mandate SUBMITTED (200)',
        status: 200,
        body: { status: 'SUBMITTED', failureReason: null },
        expect: 'AutoPay screen waits ("Waiting for bank approval") and polls every 4 s; it shows the stalled state after 10 minutes.',
      },
      {
        id: 'approved',
        label: 'Mandate APPROVED (200)',
        status: 200,
        body: { status: 'APPROVED', failureReason: null },
        expect: 'App replaces to the AutoPay success screen, which routes to readiness or compliance; the timeline shows "AutoPay confirmed: NA" (no createdAt).',
      },
      {
        id: 'rejected-with-reason',
        label: 'Mandate REJECTED with failureReason (200)',
        status: 200,
        body: { status: 'REJECTED', failureReason: 'Customer declined the mandate request' },
        expect: 'If pending was seen in this visit the app opens AutoPay failed showing the reason; if the order is gone (details 404) it goes to order-failed instead.',
      },
      {
        id: 'rejected-no-reason',
        label: 'Mandate REJECTED, failureReason null (200)',
        status: 200,
        body: { status: 'REJECTED', failureReason: null },
        expect: 'Same failed path as REJECTED, with no specific reason on the AutoPay failed screen.',
      },
      {
        id: 'cancelled',
        label: 'Mandate CANCELLED (200)',
        status: 200,
        body: { status: 'CANCELLED', failureReason: null },
        expect: 'Same failed path as REJECTED ("AutoPay was not approved" / Retry AutoPay); a live SIP shows as cancelled by the bank.',
      },
    ],
  },
];
