import type { EndpointVariants } from './types.ts';

type Tone = 'info' | 'success' | 'error';
type DisplayStatus =
  | 'scheduled'
  | 'payment_received'
  | 'invested'
  | 'processing'
  | 'submitted'
  | 'successful'
  | 'failed'
  | 'cancelled'
  | 'reversed';
type Phase = 'queued' | 'placed' | 'processing' | 'paid_out' | 'partly_paid_out' | 'not_accepted' | 'reversed';
type StepKey =
  | 'payment_received'
  | 'units_allotting'
  | 'units_allotted'
  | 'requested'
  | 'with_fund_house'
  | 'processing_to_bank'
  | 'credited'
  | 'latest_expected';
type StepState = 'done' | 'failed' | 'pending' | 'skipped';
type OrderKind = 'sip' | 'lumpsum';

interface Fund {
  fundId: string;
  fundName: string;
  isin: string;
  amc: string;
  schemeName: string;
}

interface Bank {
  bankName: string | null;
  accountLast4: string | null;
}

interface TimelineStep {
  key: StepKey;
  label: string;
  state: StepState;
  at: string | null;
  subtitle: string | null;
  isCurrent: boolean;
}

interface Sale {
  units: number;
  price: number;
  amount: number;
}

interface WithdrawalPart {
  folioNumber: string;
  amount: number;
  phase: Phase;
  redeemedUnits: number | null;
  redeemedPrice: number | null;
  redeemedAmount: number | null;
  paidOutAt: string | null;
  failureReason: string | null;
}

interface WithdrawalFailure {
  code: string | null;
  reason: string;
  actionBody: string;
}

interface WithdrawalFixture {
  id: string;
  investmentOrderId: string | null;
  amount: number;
  fund: Fund;
  bank: Bank;
  phase: Phase;
  isLate: boolean;
  createdAt: string;
  tradeDate: string;
  usuallyPaidOutBy: string;
  latestBy: string;
  endedAt: string | null;
  headline: string;
  subText: string;
  listDate: string;
  listDescription: string | null;
  failure: WithdrawalFailure | null;
  sale: (Sale & { tradedOn: string }) | null;
  timeline: TimelineStep[];
  parts: WithdrawalPart[];
}

interface Allotment {
  units: number;
  price: number;
  amount: number;
  tradedOn: string;
}

interface PurchaseRowInput {
  id: string;
  investmentOrderId: string | null;
  amount: number;
  orderKind: OrderKind;
  status: DisplayStatus;
  fund: Fund;
  listDate: string;
  listDescription: string | null;
  failureCode: string | null;
  failureReason: string | null;
  expectedAllotmentAt: string | null;
}

interface PurchaseFixture extends PurchaseRowInput {
  frequencyLabel: 'Daily' | 'Monthly' | null;
  folioNumber: string | null;
  bank: Bank;
  paymentMethod: string | null;
  headline: string;
  actionTitle: string | null;
  actionBody: string | null;
  subText: string;
  allotment: Allotment | null;
  timeline: TimelineStep[];
}

interface TransactionRow {
  id: string;
  investmentOrderId: string | null;
  redemptionOrderId: null;
  amount: number;
  type: 'investment' | 'withdrawal';
  orderKind: OrderKind | 'withdrawal';
  isin: string;
  fundName: string | null;
  date: string;
  status: DisplayStatus;
  statusLabel: string;
  tone: Tone;
  description: string | null;
  failureCode: string | null;
  failureReason: string | null;
  expectedAllotmentAt: string | null;
}

interface PendingInvestment {
  purchaseId: string;
  investmentOrderId: string | null;
  amount: number;
  debitedOn: string;
  fundId: string | null;
  fundName: string | null;
  isin: string;
  orderKind: OrderKind;
  frequency: 'daily' | 'monthly' | null;
  expectedAllotmentAt: string | null;
}

interface RefundPendingPayment extends PendingInvestment {
  failedOn: string | null;
  failureReason: string;
}

interface RecentWithdrawal {
  id: string;
  amount: number;
  phase: Phase;
  isLate: boolean;
  investmentOrderId: string | null;
  tradeDate: string;
  usuallyPaidOutBy: string;
  latestBy: string;
  endedAt: string | null;
}

interface SummaryInput {
  invested: number;
  current: number;
  cagr: number;
  xirr: number;
  pending?: PendingInvestment[];
  refunds?: RefundPendingPayment[];
  withdrawals?: RecentWithdrawal[];
}

interface HoldingRow {
  isin: string;
  schemeName: string;
  investedAmount: number;
  currentMarketValue: number;
  asOn: string;
}

interface WithdrawableFolio {
  folioNumber: string;
  investmentOrderId: string | null;
  withdrawableAmount: number;
}

interface PayoutBank {
  bankName: string;
  accountLast4: string | null;
  isVerified: boolean;
}

interface TransactionsPageInput {
  history: TransactionRow[];
  page: number;
  pageSize: number;
  month?: string;
}

interface ValidationErrors {
  [field: string]: string | ValidationErrors;
}

const SMART_BASKET: Fund = {
  fundId: 'FND10000001',
  fundName: 'Smart Basket',
  isin: 'INF000TEST01',
  amc: 'Sample AMC',
  schemeName: 'SAMPLE MULTI ASSET FUND - DIRECT PLAN - GROWTH',
};
const LIQUID_FUND: Fund = {
  fundId: 'FND10000002',
  fundName: 'Sample Liquid Fund',
  isin: 'INF000TEST02',
  amc: 'Sample AMC',
  schemeName: 'SAMPLE LIQUID FUND - DIRECT PLAN - GROWTH',
};
const TAX_SAVER: Fund = {
  fundId: 'FND10000003',
  fundName: 'Tax Saver',
  isin: 'INF000TEST03',
  amc: 'Sample AMC',
  schemeName: 'SAMPLE ELSS TAX SAVER FUND - DIRECT PLAN - GROWTH',
};

const SAMPLE_BANK: Bank = { bankName: 'Sample Bank', accountLast4: '4321' };
const NO_BANK: Bank = { bankName: null, accountLast4: null };
const PAYOUT_BANK: PayoutBank = { bankName: 'Sample Bank', accountLast4: '4321', isVerified: true };

const USER_ID = 'USR10000001';
const SIP_DAILY = 'INV_ORD10000001';
const SIP_MONTHLY = 'INV_ORD10000002';
const LUMPSUM_AWAITING = 'INV_ORD10000003';
const SIP_ELSS = 'INV_ORD10000004';
const LUMPSUM_PROCESSING = 'INV_ORD10000005';
const LUMPSUM_CANCELLED = 'INV_ORD10000006';
const LUMPSUM_REFUND = 'INV_ORD10000007';
const LUMPSUM_RETURNING = 'INV_ORD10000008';

const FOLIO_MAIN = '91234567/01';
const FOLIO_SECOND = '91234567/02';
const FOLIO_LIQUID = '91234568/01';
const FOLIO_ELSS = '91234569/01';
const FOLIO_OTHER = '55443322/01';

const REQUEST_ID = '3f2b8c1e-6a4d-4e7b-9c1a-2d5e8f0a1b2c';
const RESENT_REQUEST_ID = '7d4e2a90-1c3b-4f5e-8a6d-9b0c1e2f3a4b';

const STATUS: Record<DisplayStatus, { label: string; tone: Tone }> = {
  scheduled: { label: 'Scheduled', tone: 'info' },
  payment_received: { label: 'Payment received', tone: 'info' },
  invested: { label: 'Invested', tone: 'success' },
  processing: { label: 'Processing', tone: 'info' },
  submitted: { label: 'Processing', tone: 'info' },
  successful: { label: 'Processed', tone: 'success' },
  failed: { label: 'Failed', tone: 'error' },
  cancelled: { label: 'Cancelled', tone: 'info' },
  reversed: { label: 'Reversed', tone: 'error' },
};

const PHASE_STATUS: Record<Phase, DisplayStatus> = {
  queued: 'submitted',
  placed: 'submitted',
  processing: 'submitted',
  paid_out: 'successful',
  partly_paid_out: 'successful',
  not_accepted: 'failed',
  reversed: 'reversed',
};

const MONEY_DEBITED: DisplayStatus[] = ['payment_received', 'submitted', 'invested', 'successful', 'reversed'];
const OPEN_PHASES: Phase[] = ['queued', 'placed', 'processing'];

const MARKET_HOLIDAYS_2026 = new Set([
  '2026-01-15',
  '2026-01-26',
  '2026-03-03',
  '2026-03-26',
  '2026-03-31',
  '2026-04-03',
  '2026-04-14',
  '2026-05-01',
  '2026-05-28',
  '2026-06-26',
  '2026-09-14',
  '2026-10-02',
]);

const PAID_OUT_COPY =
  'We have processed your withdrawal to your bank account. The money reaches you in 1-2 working days.';
const NOT_ACCEPTED_COPY = 'We couldn’t process this withdrawal. Your units remain invested.';
const NOT_ACCEPTED_HEADLINE = 'The fund house didn’t accept this withdrawal';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function step(
  key: StepKey,
  label: string,
  state: StepState,
  at: string | null,
  subtitle: string | null,
  isCurrent = false,
): TimelineStep {
  return { key, label, state, at, subtitle, isCurrent };
}

function part(
  folioNumber: string,
  amount: number,
  phase: Phase,
  sale: Sale | null = null,
  paidOutAt: string | null = null,
  failureReason: string | null = null,
): WithdrawalPart {
  return {
    folioNumber,
    amount,
    phase,
    redeemedUnits: sale?.units ?? null,
    redeemedPrice: sale?.price ?? null,
    redeemedAmount: sale?.amount ?? null,
    paidOutAt,
    failureReason,
  };
}

function nestError(statusCode: number, error: string, message: string) {
  return { message, error, statusCode };
}

function badRequest(message: string) {
  return nestError(400, 'Bad Request', message);
}

function notFound(message: string) {
  return nestError(404, 'Not Found', message);
}

function conflict(message: string) {
  return nestError(409, 'Conflict', message);
}

function otpError(error: string, message: string) {
  return { error, message };
}

function unprocessable(errors: ValidationErrors) {
  return { status: 422, errors };
}

function summary(input: SummaryInput) {
  const pending = input.pending ?? [];
  const refunds = input.refunds ?? [];
  const pendingAmount = sum(pending.map((row) => row.amount));
  const gain = input.current - input.invested;
  const earliest = pending.reduce<string | null>(
    (soonest, row) =>
      row.expectedAllotmentAt && (!soonest || row.expectedAllotmentAt < soonest) ? row.expectedAllotmentAt : soonest,
    null,
  );
  return {
    totalInvestedAmount: round2(input.invested + pendingAmount),
    currentMarketValue: round2(input.current + pendingAmount),
    returnsAndLoss: round2(gain),
    returnsAndLossPercentage: input.invested > 0 ? round2((gain / input.invested) * 100) : 0,
    cagr: input.cagr,
    xirr: input.xirr,
    pendingInvestmentAmount: pendingAmount,
    earliestExpectedAllotmentAt: earliest,
    pendingInvestments: pending,
    refundPendingAmount: sum(refunds.map((row) => row.amount)),
    refundPendingPayments: refunds,
    withdrawals: input.withdrawals ?? [],
  };
}

function holdings(rows: HoldingRow[], pending = 0) {
  return {
    holdings: rows,
    totalInvestedAmount: sum(rows.map((row) => row.investedAmount)) + pending,
    totalCurrentMarketValue: sum(rows.map((row) => row.currentMarketValue)) + pending,
    pendingInvestmentAmount: pending,
  };
}

function holding(fund: Fund, investedAmount: number, currentMarketValue: number): HoldingRow {
  return { isin: fund.isin, schemeName: fund.schemeName, investedAmount, currentMarketValue, asOn: '2026-10-09' };
}

function folio(folioNumber: string, investmentOrderId: string | null, withdrawableAmount: number): WithdrawableFolio {
  return { folioNumber, investmentOrderId, withdrawableAmount };
}

function preview(payoutBank: PayoutBank | null, tradeDate: string, tradesToday: boolean, usuallyPaidOutBy: string, latestBy: string) {
  return { payoutBank, tradeDate, tradesToday, usuallyPaidOutBy, latestBy };
}

function pendingRow(
  purchaseId: string,
  investmentOrderId: string,
  amount: number,
  debitedOn: string,
  orderKind: OrderKind,
  frequency: 'daily' | 'monthly' | null,
  expectedAllotmentAt: string,
): PendingInvestment {
  return {
    purchaseId,
    investmentOrderId,
    amount,
    debitedOn,
    fundId: SMART_BASKET.fundId,
    fundName: SMART_BASKET.fundName,
    isin: SMART_BASKET.isin,
    orderKind,
    frequency,
    expectedAllotmentAt,
  };
}

function recentWithdrawal(f: WithdrawalFixture): RecentWithdrawal {
  return {
    id: f.id,
    amount: f.amount,
    phase: f.phase,
    isLate: f.isLate,
    investmentOrderId: f.investmentOrderId,
    tradeDate: f.tradeDate,
    usuallyPaidOutBy: f.usuallyPaidOutBy,
    latestBy: f.latestBy,
    endedAt: f.endedAt,
  };
}

function withdrawalRow(f: WithdrawalFixture): TransactionRow {
  const status = PHASE_STATUS[f.phase];
  return {
    id: f.id,
    investmentOrderId: f.investmentOrderId,
    redemptionOrderId: null,
    amount: f.amount,
    type: 'withdrawal',
    orderKind: 'withdrawal',
    isin: f.fund.isin,
    fundName: f.fund.fundName,
    date: f.listDate,
    status,
    statusLabel: STATUS[status].label,
    tone: STATUS[status].tone,
    description: f.listDescription,
    failureCode: null,
    failureReason: null,
    expectedAllotmentAt: null,
  };
}

function withdrawalDetail(f: WithdrawalFixture) {
  const status = PHASE_STATUS[f.phase];
  const open = OPEN_PHASES.includes(f.phase);
  return {
    id: f.id,
    investmentOrderId: f.investmentOrderId,
    redemptionOrderId: null,
    amount: f.amount,
    type: 'withdrawal',
    orderKind: 'withdrawal',
    frequencyLabel: null,
    status,
    statusLabel: STATUS[status].label,
    tone: STATUS[status].tone,
    headline: f.headline,
    actionTitle: f.failure ? 'What to do next' : null,
    actionBody: f.failure?.actionBody ?? null,
    subText: f.subText,
    moneyDebited: MONEY_DEBITED.includes(status),
    retryable: false,
    cta: null,
    failureCode: f.failure?.code ?? null,
    failureReason: f.failure?.reason ?? null,
    fundId: f.fund.fundId,
    fundName: f.fund.fundName,
    isin: f.fund.isin,
    folioNumber: f.parts.length === 1 ? f.parts[0].folioNumber : null,
    amcs: [f.fund.amc],
    txnId: f.id,
    bankName: f.bank.bankName,
    accountLast4: f.bank.accountLast4,
    paymentMethod: null,
    allottedUnits: f.sale?.units ?? null,
    purchasedPrice: f.sale?.price ?? null,
    purchasedAmount: f.sale?.amount ?? null,
    tradedOn: f.sale?.tradedOn ?? null,
    expectedAllotmentAt: open ? (f.isLate ? f.latestBy : f.usuallyPaidOutBy) : null,
    timeline: f.timeline,
    withdrawalId: f.id.startsWith('WDR') ? f.id : null,
    phase: f.phase,
    isLate: f.isLate,
    tradeDate: f.tradeDate,
    usuallyPaidOutBy: f.usuallyPaidOutBy,
    latestBy: f.latestBy,
    parts: f.parts,
  };
}

function purchaseRow(p: PurchaseRowInput): TransactionRow {
  return {
    id: p.id,
    investmentOrderId: p.investmentOrderId,
    redemptionOrderId: null,
    amount: p.amount,
    type: 'investment',
    orderKind: p.orderKind,
    isin: p.fund.isin,
    fundName: p.fund.fundName,
    date: p.listDate,
    status: p.status,
    statusLabel: STATUS[p.status].label,
    tone: STATUS[p.status].tone,
    description: p.listDescription,
    failureCode: p.failureCode,
    failureReason: p.status === 'failed' ? p.failureReason : null,
    expectedAllotmentAt: p.status === 'payment_received' ? p.expectedAllotmentAt : null,
  };
}

function purchaseDetail(p: PurchaseFixture) {
  return {
    id: p.id,
    investmentOrderId: p.investmentOrderId,
    redemptionOrderId: null,
    amount: p.amount,
    type: 'investment',
    orderKind: p.orderKind,
    frequencyLabel: p.frequencyLabel,
    status: p.status,
    statusLabel: STATUS[p.status].label,
    tone: STATUS[p.status].tone,
    headline: p.headline,
    actionTitle: p.actionTitle,
    actionBody: p.actionBody,
    subText: p.subText,
    moneyDebited: MONEY_DEBITED.includes(p.status),
    retryable: false,
    cta: null,
    failureCode: p.failureCode,
    failureReason: p.status === 'failed' ? p.failureReason : null,
    fundId: p.fund.fundId,
    fundName: p.fund.fundName,
    isin: p.fund.isin,
    folioNumber: p.folioNumber,
    amcs: [p.fund.amc],
    txnId: p.id,
    bankName: p.bank.bankName,
    accountLast4: p.bank.accountLast4,
    paymentMethod: p.paymentMethod,
    allottedUnits: p.allotment?.units ?? null,
    purchasedPrice: p.allotment?.price ?? null,
    purchasedAmount: p.allotment?.amount ?? null,
    tradedOn: p.allotment?.tradedOn ?? null,
    expectedAllotmentAt: p.status === 'payment_received' ? p.expectedAllotmentAt : null,
    timeline: p.timeline,
  };
}

function recentMonths(history: TransactionRow[]) {
  const counts = new Map<string, number>();
  for (const row of history) {
    const month = row.date.slice(0, 7);
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 6)
    .map(([month, count]) => ({ month, count }));
}

function transactionsPage({ history, page, pageSize, month }: TransactionsPageInput) {
  const scope = month ? history.filter((row) => row.date.slice(0, 7) === month) : history;
  const offset = (page - 1) * pageSize;
  const data = scope.slice(offset, offset + pageSize);
  return {
    data,
    total: scope.length,
    meta: {
      page,
      pageSize,
      totalPages: Math.ceil(scope.length / pageSize),
      hasMore: offset + data.length < scope.length,
      ...(month ? { month } : {}),
      months: recentMonths(history),
    },
  };
}

function marketDaysUpTo(lastDay: string, count: number): string[] {
  const days: string[] = [];
  const cursor = new Date(`${lastDay}T00:00:00.000Z`);
  while (days.length < count) {
    const day = cursor.toISOString().slice(0, 10);
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !MARKET_HOLIDAYS_2026.has(day)) days.push(day);
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return days;
}

const W_PLACED: WithdrawalFixture = {
  id: 'WDR10000001',
  investmentOrderId: SIP_DAILY,
  amount: 1500,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'placed',
  isLate: false,
  createdAt: '2026-10-12T04:30:00.000Z',
  tradeDate: '2026-10-12',
  usuallyPaidOutBy: '2026-10-15',
  latestBy: '2026-10-19',
  endedAt: null,
  headline: 'Expected by 15 Oct',
  subText: '₹1,500 requested on 12 Oct.',
  listDate: '2026-10-12T04:30:00.000Z',
  listDescription: 'You will get money by 15 Oct 2026.',
  failure: null,
  sale: null,
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-12T04:30:00.000Z', null, true),
    step('with_fund_house', 'With fund house', 'pending', null, 'Goes to the fund house on 12 Oct'),
    step('processing_to_bank', 'Processing to your bank', 'pending', null, null),
    step('credited', 'Usually credited to your account', 'pending', null, 'Expected by 15 Oct'),
  ],
  parts: [part(FOLIO_MAIN, 1500, 'placed')],
};

const W_QUEUED: WithdrawalFixture = {
  id: 'WDR10000002',
  investmentOrderId: SIP_DAILY,
  amount: 2000,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'queued',
  isLate: false,
  createdAt: '2026-10-12T10:15:00.000Z',
  tradeDate: '2026-10-13',
  usuallyPaidOutBy: '2026-10-16',
  latestBy: '2026-10-21',
  endedAt: null,
  headline: 'Expected by 16 Oct',
  subText: '₹2,000 requested on 12 Oct.',
  listDate: '2026-10-12T10:15:00.000Z',
  listDescription: 'You will get money by 16 Oct 2026.',
  failure: null,
  sale: null,
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-12T10:15:00.000Z', null, true),
    step('with_fund_house', 'With fund house', 'pending', null, 'Goes to the fund house on 13 Oct'),
    step('processing_to_bank', 'Processing to your bank', 'pending', null, null),
    step('credited', 'Usually credited to your account', 'pending', null, 'Expected by 16 Oct'),
  ],
  parts: [part(FOLIO_MAIN, 2000, 'queued')],
};

const W_VERIFIED_QUEUED: WithdrawalFixture = {
  ...W_QUEUED,
  id: 'WDR10000001',
  amount: 1500,
  subText: '₹1,500 requested on 12 Oct.',
  parts: [part(FOLIO_MAIN, 1500, 'queued')],
};

const W_PROCESSING: WithdrawalFixture = {
  id: 'WDR10000003',
  investmentOrderId: SIP_DAILY,
  amount: 1500,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'processing',
  isLate: false,
  createdAt: '2026-10-09T05:00:00.000Z',
  tradeDate: '2026-10-09',
  usuallyPaidOutBy: '2026-10-14',
  latestBy: '2026-10-16',
  endedAt: null,
  headline: 'Expected by 14 Oct',
  subText: '₹1,500 requested on 9 Oct.',
  listDate: '2026-10-09T05:00:00.000Z',
  listDescription: 'You will get money by 14 Oct 2026.',
  failure: null,
  sale: null,
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-09T05:00:00.000Z', null),
    step('with_fund_house', 'With fund house', 'done', '2026-10-09T11:30:00.000Z', null),
    step('processing_to_bank', 'Processing to your bank', 'pending', null, null, true),
    step('credited', 'Usually credited to your account', 'pending', null, 'Expected by 14 Oct'),
  ],
  parts: [part(FOLIO_MAIN, 1500, 'processing')],
};

const W_DUE_TODAY: WithdrawalFixture = {
  id: 'WDR10000004',
  investmentOrderId: SIP_DAILY,
  amount: 1000,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'processing',
  isLate: false,
  createdAt: '2026-10-07T04:45:00.000Z',
  tradeDate: '2026-10-07',
  usuallyPaidOutBy: '2026-10-12',
  latestBy: '2026-10-14',
  endedAt: null,
  headline: 'Expected by 12 Oct',
  subText: '₹1,000 requested on 7 Oct.',
  listDate: '2026-10-07T04:45:00.000Z',
  listDescription: 'You will get money by 12 Oct 2026.',
  failure: null,
  sale: null,
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-07T04:45:00.000Z', null),
    step('with_fund_house', 'With fund house', 'done', '2026-10-07T11:00:00.000Z', null),
    step('processing_to_bank', 'Processing to your bank', 'pending', null, null),
    step('credited', 'Usually credited to your account', 'pending', null, 'Expected by 12 Oct', true),
    step('latest_expected', 'Latest expected', 'pending', null, 'By 14 Oct'),
  ],
  parts: [part(FOLIO_MAIN, 1000, 'processing')],
};

const W_LATE: WithdrawalFixture = {
  id: 'WDR10000005',
  investmentOrderId: SIP_DAILY,
  amount: 3000,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'processing',
  isLate: true,
  createdAt: '2026-10-06T06:00:00.000Z',
  tradeDate: '2026-10-06',
  usuallyPaidOutBy: '2026-10-09',
  latestBy: '2026-10-13',
  endedAt: null,
  headline: 'Expected by 13 Oct',
  subText: '₹3,000 requested on 6 Oct.',
  listDate: '2026-10-06T06:00:00.000Z',
  listDescription: 'You will get money by 13 Oct 2026.',
  failure: null,
  sale: null,
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-06T06:00:00.000Z', null),
    step('with_fund_house', 'With fund house', 'done', '2026-10-06T11:00:00.000Z', null),
    step('processing_to_bank', 'Processing to your bank', 'pending', null, null),
    step('latest_expected', 'Latest expected', 'pending', null, 'By 13 Oct', true),
  ],
  parts: [part(FOLIO_MAIN, 3000, 'processing')],
};

const W_OVERDUE: WithdrawalFixture = {
  id: 'WDR10000006',
  investmentOrderId: SIP_DAILY,
  amount: 2500,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'processing',
  isLate: true,
  createdAt: '2026-10-01T05:30:00.000Z',
  tradeDate: '2026-10-01',
  usuallyPaidOutBy: '2026-10-07',
  latestBy: '2026-10-09',
  endedAt: null,
  headline: 'Expected by 9 Oct',
  subText: '₹2,500 requested on 1 Oct.',
  listDate: '2026-10-01T05:30:00.000Z',
  listDescription: 'You will get money by 09 Oct 2026.',
  failure: null,
  sale: null,
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-01T05:30:00.000Z', null),
    step('with_fund_house', 'With fund house', 'done', '2026-10-01T11:00:00.000Z', null),
    step('processing_to_bank', 'Processing to your bank', 'pending', null, null),
    step('latest_expected', 'Latest expected', 'pending', null, 'By 9 Oct', true),
  ],
  parts: [part(FOLIO_MAIN, 2500, 'processing')],
};

const W_PAID: WithdrawalFixture = {
  id: 'WDR10000007',
  investmentOrderId: SIP_DAILY,
  amount: 1500,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'paid_out',
  isLate: false,
  createdAt: '2026-10-07T05:30:00.000Z',
  tradeDate: '2026-10-07',
  usuallyPaidOutBy: '2026-10-12',
  latestBy: '2026-10-14',
  endedAt: '2026-10-09T09:30:00.000Z',
  headline: 'Paid out to your bank',
  subText: '₹1,500 requested on 7 Oct.',
  listDate: '2026-10-07T05:30:00.000Z',
  listDescription: PAID_OUT_COPY,
  failure: null,
  sale: { units: 61.067, price: 24.5631, amount: 1499.99, tradedOn: '2026-10-07' },
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-07T05:30:00.000Z', null),
    step('with_fund_house', 'With fund house', 'done', '2026-10-07T11:00:00.000Z', null),
    step('processing_to_bank', 'Processing to your bank', 'done', '2026-10-09T09:30:00.000Z', '61.067 units sold at ₹24.56'),
    step('credited', 'Credited to your account', 'done', '2026-10-09T09:30:00.000Z', null),
  ],
  parts: [
    part(FOLIO_MAIN, 1500, 'paid_out', { units: 61.067, price: 24.5631, amount: 1499.99 }, '2026-10-09T09:30:00.000Z'),
  ],
};

const W_PAID_LATE: WithdrawalFixture = {
  id: 'WDR10000008',
  investmentOrderId: SIP_DAILY,
  amount: 1500,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'paid_out',
  isLate: false,
  createdAt: '2026-10-05T05:00:00.000Z',
  tradeDate: '2026-10-05',
  usuallyPaidOutBy: '2026-10-08',
  latestBy: '2026-10-12',
  endedAt: '2026-10-09T09:30:00.000Z',
  headline: 'Paid out to your bank',
  subText: '₹1,500 requested on 5 Oct.',
  listDate: '2026-10-05T05:00:00.000Z',
  listDescription: PAID_OUT_COPY,
  failure: null,
  sale: { units: 61.697, price: 24.312, amount: 1499.98, tradedOn: '2026-10-05' },
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-05T05:00:00.000Z', null),
    step('with_fund_house', 'With fund house', 'done', '2026-10-05T11:00:00.000Z', null),
    step('processing_to_bank', 'Processing to your bank', 'done', '2026-10-09T09:30:00.000Z', '61.697 units sold at ₹24.31'),
    step('latest_expected', 'Credited to your account', 'done', '2026-10-09T09:30:00.000Z', null),
  ],
  parts: [
    part(FOLIO_MAIN, 1500, 'paid_out', { units: 61.697, price: 24.312, amount: 1499.98 }, '2026-10-09T09:30:00.000Z'),
  ],
};

const W_PARTLY: WithdrawalFixture = {
  id: 'WDR10000009',
  investmentOrderId: SIP_DAILY,
  amount: 1500,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'partly_paid_out',
  isLate: false,
  createdAt: '2026-10-07T06:00:00.000Z',
  tradeDate: '2026-10-07',
  usuallyPaidOutBy: '2026-10-12',
  latestBy: '2026-10-14',
  endedAt: '2026-10-09T09:30:00.000Z',
  headline: '₹1,000 paid out, ₹500 not accepted',
  subText: '₹1,500 requested on 7 Oct.',
  listDate: '2026-10-07T06:00:00.000Z',
  listDescription: PAID_OUT_COPY,
  failure: null,
  sale: { units: 40.711, price: 24.5631, amount: 999.99, tradedOn: '2026-10-07' },
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-07T06:00:00.000Z', null),
    step('with_fund_house', 'With fund house', 'done', '2026-10-07T11:00:00.000Z', null),
    step('processing_to_bank', 'Processing to your bank', 'done', '2026-10-09T09:30:00.000Z', '40.711 units sold at ₹24.56'),
    step('credited', 'Credited to your account', 'done', '2026-10-09T09:30:00.000Z', null),
  ],
  parts: [
    part(FOLIO_MAIN, 1000, 'paid_out', { units: 40.711, price: 24.5631, amount: 999.99 }, '2026-10-09T09:30:00.000Z'),
    part(FOLIO_SECOND, 500, 'not_accepted', null, null, 'Not enough balance in your folio to withdraw'),
  ],
};

function notAccepted(
  id: string,
  investmentOrderId: string,
  amount: number,
  fund: Fund,
  folioNumber: string,
  createdAt: string,
  failure: WithdrawalFailure,
): WithdrawalFixture {
  return {
    id,
    investmentOrderId,
    amount,
    fund,
    bank: SAMPLE_BANK,
    phase: 'not_accepted',
    isLate: false,
    createdAt,
    tradeDate: '2026-10-08',
    usuallyPaidOutBy: '2026-10-13',
    latestBy: '2026-10-15',
    endedAt: '2026-10-09T10:00:00.000Z',
    headline: NOT_ACCEPTED_HEADLINE,
    subText: `₹${amount.toLocaleString('en-IN')} requested on 8 Oct.`,
    listDate: createdAt,
    listDescription: NOT_ACCEPTED_COPY,
    failure,
    sale: null,
    timeline: [
      step('requested', 'Requested', 'done', createdAt, null),
      step('with_fund_house', 'With fund house', 'failed', '2026-10-09T10:00:00.000Z', null),
      step('processing_to_bank', 'Processing to your bank', 'skipped', null, null),
      step('credited', 'Usually credited to your account', 'skipped', null, null),
    ],
    parts: [part(folioNumber, amount, 'not_accepted', null, null, failure.reason)],
  };
}

const W_NOT_ACCEPTED = notAccepted('WDR10000010', SIP_DAILY, 1500, SMART_BASKET, FOLIO_MAIN, '2026-10-08T04:30:00.000Z', {
  code: 'folio_balance_insufficient',
  reason: 'Not enough balance in your folio to withdraw',
  actionBody: 'Check your holdings and withdraw a smaller amount.',
});

const W_LOCK_IN = notAccepted('WDR10000011', SIP_ELSS, 1000, TAX_SAVER, FOLIO_ELSS, '2026-10-08T05:00:00.000Z', {
  code: 'folio_balance_under_lock_in',
  reason: 'These units are still under lock-in',
  actionBody: 'Withdraw after the lock-in period ends.',
});

const W_REJECTED_OTHER = notAccepted('WDR10000012', SIP_DAILY, 1500, SMART_BASKET, FOLIO_MAIN, '2026-10-08T05:30:00.000Z', {
  code: 'amc_rejected',
  reason: 'The fund house didn’t accept this withdrawal',
  actionBody: 'Nothing was sold, so the amount is back in your Total value. You can try again.',
});

const W_REVERSED: WithdrawalFixture = {
  id: 'WDR10000013',
  investmentOrderId: SIP_DAILY,
  amount: 1500,
  fund: SMART_BASKET,
  bank: SAMPLE_BANK,
  phase: 'reversed',
  isLate: false,
  createdAt: '2026-10-01T04:30:00.000Z',
  tradeDate: '2026-10-01',
  usuallyPaidOutBy: '2026-10-07',
  latestBy: '2026-10-09',
  endedAt: '2026-10-09T08:00:00.000Z',
  headline: 'This withdrawal was reversed',
  subText: '₹1,500 requested on 1 Oct.',
  listDate: '2026-10-01T04:30:00.000Z',
  listDescription: null,
  failure: null,
  sale: null,
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-01T04:30:00.000Z', null),
    step('with_fund_house', 'With fund house', 'done', '2026-10-01T11:00:00.000Z', null),
    step('processing_to_bank', 'Processing to your bank', 'done', '2026-10-06T09:30:00.000Z', null),
    step('credited', 'Usually credited to your account', 'failed', '2026-10-09T08:00:00.000Z', null),
  ],
  parts: [part(FOLIO_MAIN, 1500, 'reversed', { units: 62.472, price: 24.0105, amount: 1499.98 })],
};

const W_OTHER_HOLDINGS: WithdrawalFixture = {
  id: 'WDR10000014',
  investmentOrderId: null,
  amount: 1200,
  fund: LIQUID_FUND,
  bank: NO_BANK,
  phase: 'placed',
  isLate: false,
  createdAt: '2026-10-12T05:00:00.000Z',
  tradeDate: '2026-10-12',
  usuallyPaidOutBy: '2026-10-15',
  latestBy: '2026-10-19',
  endedAt: null,
  headline: 'Expected by 15 Oct',
  subText: '₹1,200 requested on 12 Oct.',
  listDate: '2026-10-12T05:00:00.000Z',
  listDescription: 'You will get money by 15 Oct 2026.',
  failure: null,
  sale: null,
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-12T05:00:00.000Z', null, true),
    step('with_fund_house', 'With fund house', 'pending', null, 'Goes to the fund house on 12 Oct'),
    step('processing_to_bank', 'Processing to your bank', 'pending', null, null),
    step('credited', 'Usually credited to your account', 'pending', null, 'Expected by 15 Oct'),
  ],
  parts: [part(FOLIO_OTHER, 1200, 'placed')],
};

const W_LEGACY: WithdrawalFixture = {
  id: 'mfr_b5c6d7e8f90a1b2c3d4e5f60718293a4',
  investmentOrderId: null,
  amount: 2000,
  fund: LIQUID_FUND,
  bank: NO_BANK,
  phase: 'paid_out',
  isLate: false,
  createdAt: '2026-10-01T05:00:00.000Z',
  tradeDate: '2026-10-01',
  usuallyPaidOutBy: '2026-10-07',
  latestBy: '2026-10-09',
  endedAt: '2026-10-06T09:30:00.000Z',
  headline: 'Paid out to your bank',
  subText: '₹2,000 requested on 1 Oct.',
  listDate: '2026-10-01',
  listDescription: PAID_OUT_COPY,
  failure: null,
  sale: { units: 82.923, price: 24.1187, amount: 1999.99, tradedOn: '2026-10-01' },
  timeline: [
    step('requested', 'Requested', 'done', '2026-10-01T05:00:00.000Z', null),
    step('with_fund_house', 'With fund house', 'done', '2026-10-01T11:00:00.000Z', null),
    step('processing_to_bank', 'Processing to your bank', 'done', '2026-10-06T09:30:00.000Z', '82.923 units sold at ₹24.12'),
    step('credited', 'Credited to your account', 'done', '2026-10-06T09:30:00.000Z', null),
  ],
  parts: [
    part(FOLIO_OTHER, 2000, 'paid_out', { units: 82.923, price: 24.1187, amount: 1999.99 }, '2026-10-06T09:30:00.000Z'),
  ],
};

const P_RECEIVED: PurchaseFixture = {
  id: 'mfp_0a1b2c3d4e5f60718293a4b5c6d7e8f9',
  investmentOrderId: SIP_DAILY,
  amount: 500,
  orderKind: 'sip',
  frequencyLabel: 'Daily',
  status: 'payment_received',
  fund: SMART_BASKET,
  folioNumber: FOLIO_MAIN,
  bank: SAMPLE_BANK,
  paymentMethod: 'mandate',
  listDate: '2026-10-12',
  headline: 'Received ₹500',
  actionTitle: 'Payment received · No action needed',
  actionBody: 'Getting invested · by 14 Oct 2026',
  subText: '₹500 paid 11 Oct 2026.',
  failureCode: null,
  failureReason: null,
  listDescription: 'Payment received · getting invested by 14 Oct 2026.',
  allotment: null,
  expectedAllotmentAt: '2026-10-14T00:00:00.000Z',
  timeline: [
    step('payment_received', 'Received ₹500', 'done', '2026-10-12T09:35:12+05:30', null),
    step(
      'units_allotting',
      'Your ₹500 is getting invested',
      'pending',
      null,
      'The fund house usually takes 1–2 business days · by 13 Oct',
    ),
    step('units_allotted', 'It’ll show in your portfolio', 'pending', null, 'By 14 Oct'),
  ],
};

const P_SIP_SCHEDULED: PurchaseFixture = {
  id: 'mfp_1b2c3d4e5f60718293a4b5c6d7e8f90a',
  investmentOrderId: SIP_MONTHLY,
  amount: 2000,
  orderKind: 'sip',
  frequencyLabel: 'Monthly',
  status: 'scheduled',
  fund: LIQUID_FUND,
  folioNumber: FOLIO_LIQUID,
  bank: SAMPLE_BANK,
  paymentMethod: 'mandate',
  listDate: '2026-10-12',
  headline: 'We’re collecting ₹2,000 today',
  actionTitle: 'Collecting payment · No action needed',
  actionBody: null,
  subText: '₹2,000 scheduled 11 Oct 2026.',
  failureCode: null,
  failureReason: null,
  listDescription: 'Awaiting confirmation from your bank today.',
  allotment: null,
  expectedAllotmentAt: null,
  timeline: [
    step('payment_received', 'Awaiting confirmation from your bank', 'pending', null, '₹2,000 · Sample Bank autopay'),
    step('units_allotting', 'Your ₹2,000 will be invested by the fund house', 'pending', null, null),
    step('units_allotted', 'It’ll show in your portfolio', 'pending', null, 'By 14 Oct'),
  ],
};

const P_LUMPSUM_SCHEDULED: PurchaseFixture = {
  id: 'mfp_2c3d4e5f60718293a4b5c6d7e8f90a1b',
  investmentOrderId: LUMPSUM_AWAITING,
  amount: 5000,
  orderKind: 'lumpsum',
  frequencyLabel: null,
  status: 'scheduled',
  fund: SMART_BASKET,
  folioNumber: null,
  bank: SAMPLE_BANK,
  paymentMethod: null,
  listDate: '2026-10-12T05:00:00.000Z',
  headline: 'Complete your ₹5,000 payment',
  actionTitle: 'Action needed · Approve the payment request',
  actionBody: null,
  subText: '₹5,000 scheduled 12 Oct 2026.',
  failureCode: null,
  failureReason: null,
  listDescription: 'Complete your payment to invest.',
  allotment: null,
  expectedAllotmentAt: null,
  timeline: [
    step('payment_received', 'Awaiting your payment', 'pending', null, 'Approve the ₹5,000 request in your bank app to continue'),
    step('units_allotting', 'Your ₹5,000 will be invested by the fund house', 'pending', null, null),
    step('units_allotted', 'It’ll show in your portfolio', 'pending', null, 'By 14 Oct'),
  ],
};

const P_FAILED_BALANCE: PurchaseFixture = {
  id: 'mfp_3d4e5f60718293a4b5c6d7e8f90a1b2c',
  investmentOrderId: SIP_DAILY,
  amount: 500,
  orderKind: 'sip',
  frequencyLabel: 'Daily',
  status: 'failed',
  fund: SMART_BASKET,
  folioNumber: FOLIO_MAIN,
  bank: SAMPLE_BANK,
  paymentMethod: 'mandate',
  listDate: '2026-10-09',
  headline: 'Not enough balance in your bank',
  actionTitle: 'What to do next',
  actionBody: 'Keep enough balance in your account before your next installment.',
  subText: '₹500 attempted 08 Oct 2026.',
  failureCode: 'insufficient_funds',
  failureReason: 'Not enough balance in your bank',
  listDescription: 'Not enough balance in your bank',
  allotment: null,
  expectedAllotmentAt: null,
  timeline: [
    step('payment_received', 'Your bank didn’t complete the ₹500 payment', 'failed', '2026-10-09T17:20:05+05:30', 'Sample Bank'),
    step('units_allotting', 'The fund house couldn’t invest your ₹500', 'skipped', null, null),
    step('units_allotted', 'Nothing was invested this time', 'skipped', null, null),
  ],
};

const P_FAILED_UNMAPPED: PurchaseFixture = {
  id: 'mfp_a4b5c6d7e8f90a1b2c3d4e5f60718293',
  investmentOrderId: SIP_DAILY,
  amount: 500,
  orderKind: 'sip',
  frequencyLabel: 'Daily',
  status: 'failed',
  fund: SMART_BASKET,
  folioNumber: FOLIO_MAIN,
  bank: SAMPLE_BANK,
  paymentMethod: 'mandate',
  listDate: '2026-10-08',
  headline: 'We couldn’t collect the money — your bank didn’t complete the payment',
  actionTitle: 'What to do next',
  actionBody: 'Try again in a little while, or talk to us.',
  subText: '₹500 attempted 07 Oct 2026.',
  failureCode: 'others',
  failureReason: 'We couldn’t collect the money — your bank didn’t complete the payment',
  listDescription: 'We couldn’t collect the money — your bank didn’t complete the payment',
  allotment: null,
  expectedAllotmentAt: null,
  timeline: [
    step('payment_received', 'Your bank didn’t complete the ₹500 payment', 'failed', '2026-10-08T16:45:30+05:30', 'Sample Bank'),
    step('units_allotting', 'The fund house couldn’t invest your ₹500', 'skipped', null, null),
    step('units_allotted', 'Nothing was invested this time', 'skipped', null, null),
  ],
};

const P_FAILED_AFTER_DEBIT: PurchaseFixture = {
  id: 'mfp_8293a4b5c6d7e8f90a1b2c3d4e5f6071',
  investmentOrderId: LUMPSUM_REFUND,
  amount: 3000,
  orderKind: 'lumpsum',
  frequencyLabel: null,
  status: 'failed',
  fund: SMART_BASKET,
  folioNumber: null,
  bank: SAMPLE_BANK,
  paymentMethod: null,
  listDate: '2026-10-08T06:00:00.000Z',
  headline: 'The fund house did not receive the payment',
  actionTitle: 'What to do next',
  actionBody: 'Any amount debited will be refunded. Place the order again to invest.',
  subText: '₹3,000 attempted 08 Oct 2026.',
  failureCode: 'payment_not_received',
  failureReason: 'The fund house did not receive the payment',
  listDescription: 'The fund house did not receive the payment',
  allotment: null,
  expectedAllotmentAt: null,
  timeline: [
    step('payment_received', 'Your bank didn’t complete the ₹3,000 payment', 'failed', '2026-10-09T18:10:00+05:30', 'Sample Bank'),
    step('units_allotting', 'The fund house couldn’t invest your ₹3,000', 'skipped', null, null),
    step('units_allotted', 'Nothing was invested this time', 'skipped', null, null),
  ],
};

const P_RETURNING: PurchaseFixture = {
  id: 'mfp_93a4b5c6d7e8f90a1b2c3d4e5f607182',
  investmentOrderId: LUMPSUM_RETURNING,
  amount: 2000,
  orderKind: 'lumpsum',
  frequencyLabel: null,
  status: 'failed',
  fund: SMART_BASKET,
  folioNumber: null,
  bank: SAMPLE_BANK,
  paymentMethod: null,
  listDate: '2026-10-09T05:00:00.000Z',
  headline: 'We’re returning your ₹2,000',
  actionTitle: 'What to do next',
  actionBody: 'Any amount debited is on its way back to your bank. It reaches you in 3–5 working days.',
  subText: '₹2,000 attempted 09 Oct 2026.',
  failureCode: 'late_authorised_refunded',
  failureReason: 'Your bank approved the payment too late',
  listDescription: 'Your bank approved the payment too late',
  allotment: null,
  expectedAllotmentAt: null,
  timeline: [
    step('payment_received', 'Your bank didn’t complete the ₹2,000 payment', 'failed', null, 'Sample Bank'),
    step('units_allotting', 'The fund house couldn’t invest your ₹2,000', 'skipped', null, null),
    step('units_allotted', 'Nothing was invested this time', 'skipped', null, null),
  ],
};

const P_PROCESSING: PurchaseRowInput = {
  id: 'mfp_4e5f60718293a4b5c6d7e8f90a1b2c3d',
  investmentOrderId: LUMPSUM_PROCESSING,
  amount: 2500,
  orderKind: 'lumpsum',
  status: 'processing',
  fund: SMART_BASKET,
  listDate: '2026-10-08T07:00:00.000Z',
  listDescription: 'We’re confirming your payment.',
  failureCode: null,
  failureReason: null,
  expectedAllotmentAt: null,
};

const P_CANCELLED: PurchaseFixture = {
  id: 'mfp_5f60718293a4b5c6d7e8f90a1b2c3d4e',
  investmentOrderId: LUMPSUM_CANCELLED,
  amount: 1000,
  orderKind: 'lumpsum',
  frequencyLabel: null,
  status: 'cancelled',
  fund: SMART_BASKET,
  folioNumber: null,
  bank: SAMPLE_BANK,
  paymentMethod: null,
  listDate: '2026-10-06T08:00:00.000Z',
  headline: 'Complete your ₹1,000 payment',
  actionTitle: null,
  actionBody: null,
  subText: '₹1,000 cancelled 06 Oct 2026.',
  failureCode: null,
  failureReason: null,
  listDescription: null,
  allotment: null,
  expectedAllotmentAt: null,
  timeline: [
    step('payment_received', 'Awaiting your payment', 'skipped', null, 'Approve the ₹1,000 request in your bank app to continue'),
    step('units_allotting', 'Your ₹1,000 will be invested by the fund house', 'skipped', null, null),
    step('units_allotted', 'It’ll show in your portfolio', 'skipped', null, 'By 8 Oct'),
  ],
};

const P_INVESTED: PurchaseFixture = {
  id: 'mfp_60718293a4b5c6d7e8f90a1b2c3d4e5f',
  investmentOrderId: SIP_DAILY,
  amount: 500,
  orderKind: 'sip',
  frequencyLabel: 'Daily',
  status: 'invested',
  fund: SMART_BASKET,
  folioNumber: FOLIO_MAIN,
  bank: SAMPLE_BANK,
  paymentMethod: 'mandate',
  listDate: '2026-10-05',
  headline: 'Your money is invested',
  actionTitle: null,
  actionBody: null,
  subText: '₹500 invested 04 Oct 2026.',
  failureCode: null,
  failureReason: null,
  listDescription: 'Invested and showing in your portfolio.',
  allotment: { units: 20.851, price: 23.9789, amount: 499.98, tradedOn: '2026-10-06' },
  expectedAllotmentAt: null,
  timeline: [
    step('payment_received', 'Received ₹500', 'done', '2026-10-05T10:02:11+05:30', null),
    step('units_allotting', 'Your ₹500 is invested', 'done', '2026-10-06', null),
    step('units_allotted', 'It’s in your portfolio', 'done', '2026-10-07T08:15:40+05:30', null),
  ],
};

const P_REVERSED: PurchaseFixture = {
  id: 'mfp_718293a4b5c6d7e8f90a1b2c3d4e5f60',
  investmentOrderId: SIP_DAILY,
  amount: 500,
  orderKind: 'sip',
  frequencyLabel: 'Daily',
  status: 'reversed',
  fund: SMART_BASKET,
  folioNumber: FOLIO_MAIN,
  bank: SAMPLE_BANK,
  paymentMethod: 'mandate',
  listDate: '2026-10-01',
  headline: 'We’re collecting ₹500 today',
  actionTitle: null,
  actionBody: null,
  subText: '₹500 reversed 01 Oct 2026.',
  failureCode: null,
  failureReason: null,
  listDescription: null,
  allotment: null,
  expectedAllotmentAt: null,
  timeline: [
    step('payment_received', 'Received ₹500', 'done', '2026-10-01T10:05:00+05:30', null),
    step(
      'units_allotting',
      'Your ₹500 is getting invested',
      'skipped',
      null,
      'The fund house usually takes 1–2 business days · by 5 Oct · markets closed 2 Oct (Mahatma Gandhi Jayanti)',
    ),
    step('units_allotted', 'It’ll show in your portfolio', 'skipped', null, 'By 6 Oct'),
  ],
};

const PENDING_SIP = pendingRow(
  P_RECEIVED.id,
  SIP_DAILY,
  500,
  '2026-10-12T04:05:12.000Z',
  'sip',
  'daily',
  '2026-10-14T00:00:00.000Z',
);

const PENDING_LUMPSUM = pendingRow(
  P_LUMPSUM_SCHEDULED.id,
  LUMPSUM_AWAITING,
  5000,
  '2026-10-12T05:20:00.000Z',
  'lumpsum',
  null,
  '2026-10-14T05:20:00.000Z',
);

const REFUND_LUMPSUM: RefundPendingPayment = {
  purchaseId: P_FAILED_AFTER_DEBIT.id,
  investmentOrderId: LUMPSUM_REFUND,
  amount: 3000,
  debitedOn: '2026-10-08T06:05:00.000Z',
  fundId: SMART_BASKET.fundId,
  fundName: SMART_BASKET.fundName,
  isin: SMART_BASKET.isin,
  orderKind: 'lumpsum',
  frequency: null,
  expectedAllotmentAt: null,
  failedOn: '2026-10-09T12:40:00.000Z',
  failureReason: 'The fund house did not receive the payment',
};

const GAINS = { invested: 10000, current: 10850.25, cagr: 9.87, xirr: 12.41 };

const ALL_STATUS_HISTORY: TransactionRow[] = [
  withdrawalRow(W_QUEUED),
  purchaseRow(P_LUMPSUM_SCHEDULED),
  withdrawalRow(W_PLACED),
  purchaseRow(P_RECEIVED),
  purchaseRow(P_SIP_SCHEDULED),
  withdrawalRow(W_PROCESSING),
  purchaseRow(P_FAILED_BALANCE),
  purchaseRow(P_PROCESSING),
  withdrawalRow(W_NOT_ACCEPTED),
  withdrawalRow(W_PAID),
  purchaseRow(P_CANCELLED),
  purchaseRow(P_INVESTED),
  withdrawalRow(W_REVERSED),
  withdrawalRow(W_LEGACY),
  purchaseRow(P_REVERSED),
];

const LONG_SIP_HISTORY: TransactionRow[] = marketDaysUpTo('2026-10-07', 104).map((date, index) => ({
  id: `mfp_5e1a7c9d3b2f4e6a8c0d1e2f3a${(index + 1).toString(16).padStart(6, '0')}`,
  investmentOrderId: SIP_DAILY,
  redemptionOrderId: null,
  amount: 500,
  type: 'investment',
  orderKind: 'sip',
  isin: SMART_BASKET.isin,
  fundName: SMART_BASKET.fundName,
  date,
  status: 'invested',
  statusLabel: 'Invested',
  tone: 'success',
  description: 'Invested and showing in your portfolio.',
  failureCode: null,
  failureReason: null,
  expectedAllotmentAt: null,
}));

export const PORTFOLIO_VARIANTS: EndpointVariants[] = [
  {
    module: 'Portfolio & withdrawals',
    method: 'GET',
    path: '/api/v1/wealth/portfolio/summary',
    title: 'Portfolio summary',
    variants: [
      {
        id: 'empty',
        label: 'New user, nothing invested',
        status: 200,
        body: summary({ invested: 0, current: 0, cagr: 0, xirr: 0 }),
        expect:
          'Invest tab shows ₹0.00 total value with no strips (or the All set card when a collecting SIP has a next debit date) and withdraw shows ₹0 available.',
      },
      {
        id: 'only-pending',
        label: 'First SIP payment getting invested',
        status: 200,
        body: summary({ invested: 0, current: 0, cagr: 0, xirr: 0, pending: [PENDING_SIP] }),
        expect:
          'Total value and invested both ₹500.00 with +₹0.00 returns, plus the strip “₹500.00 of this is still getting invested · 1 payment · first one invested by 14 Oct”.',
      },
      {
        id: 'pending-two-payments',
        label: 'SIP and one-time payment getting invested',
        status: 200,
        body: summary({ invested: 0, current: 0, cagr: 0, xirr: 0, pending: [PENDING_SIP, PENDING_LUMPSUM] }),
        expect:
          'Strip reads “₹5,500 of this is still getting invested · 2 payments · first one invested by 14 Oct” and its drawer lists a daily SIP and a one-time payment.',
      },
      {
        id: 'gains',
        label: 'Invested portfolio in profit',
        status: 200,
        body: summary(GAINS),
        expect:
          'Total value ₹10,850 against ₹10,000 invested with +₹850.25 returns in the positive tone; the SIP list overview tone is up.',
      },
      {
        id: 'gains-with-pending',
        label: 'In profit with a payment getting invested',
        status: 200,
        body: summary({ ...GAINS, pending: [PENDING_SIP] }),
        expect:
          'Total value ₹11,350 and invested ₹10,500 with +₹850.25 returns, plus the “₹500.00 of this is still getting invested · 1 payment · first one invested by 14 Oct” strip.',
      },
      {
        id: 'losses',
        label: 'Invested portfolio in loss',
        status: 200,
        body: summary({ invested: 10000, current: 9420.4, cagr: -5.21, xirr: -6.48 }),
        expect: 'Returns show -₹579.60 in the negative tone and the SIP list overview shows 5.80% with a down tone.',
      },
      {
        id: 'locked-in-units',
        label: 'ELSS units still in lock-in',
        status: 200,
        body: summary({ invested: 11200, current: 12146.25, cagr: 9.64, xirr: 11.88 }),
        expect:
          'Total value ₹12,146 counts only redeemable ELSS units, so it is lower than the ₹14,090.25 that holdings report for the same funds.',
      },
      {
        id: 'refund-pending',
        label: 'Failed one-time payment awaiting refund',
        status: 200,
        body: summary({ ...GAINS, refunds: [REFUND_LUMPSUM] }),
        expect:
          'Looks the same as the profit state: refundPendingAmount and refundPendingPayments are parsed but not shown anywhere.',
      },
      {
        id: 'withdrawal-queued',
        label: 'Withdrawal waiting for next trading day',
        status: 200,
        body: summary({ ...GAINS, withdrawals: [recentWithdrawal(W_QUEUED)] }),
        expect: 'Home shows the strip “₹2,000 withdrawal requested · Goes to the fund house on 13 Oct 2026”.',
      },
      {
        id: 'withdrawal-placed',
        label: 'Withdrawal placed today',
        status: 200,
        body: summary({ ...GAINS, withdrawals: [recentWithdrawal(W_PLACED)] }),
        expect: 'Home shows the strip “₹1,500 withdrawal in progress · Expected by 15 Oct 2026”.',
      },
      {
        id: 'withdrawal-processing',
        label: 'Withdrawal with the fund house',
        status: 200,
        body: summary({ ...GAINS, withdrawals: [recentWithdrawal(W_PROCESSING)] }),
        expect: 'Home shows the strip “₹1,500 withdrawal in progress · Expected by 14 Oct 2026”.',
      },
      {
        id: 'withdrawal-late',
        label: 'Withdrawal past its usual payout day',
        status: 200,
        body: summary({ ...GAINS, withdrawals: [recentWithdrawal(W_LATE)] }),
        expect: 'Strip reads “₹3,000 withdrawal in progress · Expected by 13 Oct 2026”, using the latest date because isLate is true.',
      },
      {
        id: 'withdrawal-delayed',
        label: 'Withdrawal past its latest payout day',
        status: 200,
        body: summary({ ...GAINS, withdrawals: [recentWithdrawal(W_OVERDUE)] }),
        expect: 'Strip reads “₹2,500 withdrawal delayed · Taking longer than expected” because latestBy (9 Oct) has passed.',
      },
      {
        id: 'withdrawal-paid-out',
        label: 'Withdrawal paid out',
        status: 200,
        body: summary({ invested: 8617.55, current: 9350.26, cagr: 9.87, xirr: 12.41, withdrawals: [recentWithdrawal(W_PAID)] }),
        expect: 'Strip reads “Withdrawal paid out · ₹1,500 requested · Paid out to your bank” and total value drops to ₹9,350.',
      },
      {
        id: 'withdrawal-partly-paid-out',
        label: 'Withdrawal partly paid out',
        status: 200,
        body: summary({
          invested: 9578.37,
          current: 10345.46,
          cagr: 9.87,
          xirr: 12.41,
          withdrawals: [recentWithdrawal(W_PARTLY)],
        }),
        expect: 'Strip reads “Withdrawal partly paid out · ₹1,500 requested · Part of it was not paid out”.',
      },
      {
        id: 'withdrawal-not-accepted',
        label: 'Withdrawal not accepted',
        status: 200,
        body: summary({ ...GAINS, withdrawals: [recentWithdrawal(W_NOT_ACCEPTED)] }),
        expect: 'Strip reads “₹1,500 withdrawal not accepted · Nothing was sold” and total value is unchanged.',
      },
      {
        id: 'withdrawal-reversed',
        label: 'Withdrawal reversed',
        status: 200,
        body: summary({ ...GAINS, withdrawals: [recentWithdrawal(W_REVERSED)] }),
        expect: 'Strip reads “₹1,500 withdrawal reversed” with no subtitle.',
      },
      {
        id: 'multiple-open-withdrawals',
        label: 'Three withdrawals in progress',
        status: 200,
        body: summary({
          ...GAINS,
          withdrawals: [recentWithdrawal(W_QUEUED), recentWithdrawal(W_PLACED), recentWithdrawal(W_PROCESSING)],
        }),
        expect: 'Open withdrawals collapse into one strip “₹5,000 withdrawal in progress · View withdrawal orders”.',
      },
    ],
  },
  {
    module: 'Portfolio & withdrawals',
    method: 'GET',
    path: '/api/v1/wealth/holdings',
    title: 'Holdings by fund',
    variants: [
      {
        id: 'empty',
        label: 'No investment account yet',
        status: 200,
        body: holdings([]),
        expect: 'SIP detail screen finds no holding row and relies on the order’s own invested and current values.',
      },
      {
        id: 'pending-only',
        label: 'Money getting invested, no units yet',
        status: 200,
        body: holdings([], 500),
        expect: 'No holding rows yet, so the SIP detail screen keeps the order values that include the ₹500 still getting invested.',
      },
      {
        id: 'normal',
        label: 'One fund with units',
        status: 200,
        body: holdings([holding(SMART_BASKET, 10000, 10850.25)]),
        expect:
          'Smart Basket SIP detail can fall back to ₹10,000 invested and ₹10,850.25 current when the order itself has no invested value.',
      },
      {
        id: 'multiple-funds',
        label: 'Two funds, one with other holdings merged',
        status: 200,
        body: holdings([holding(SMART_BASKET, 10000, 10850.25), holding(LIQUID_FUND, 7150, 7325.4)]),
        expect: 'Each SIP detail screen finds its own ISIN row; the liquid fund row merges its SIP folio with the other-holdings folio.',
      },
      {
        id: 'locked-in',
        label: 'ELSS units in lock-in included',
        status: 200,
        body: holdings([holding(SMART_BASKET, 10000, 10850.25), holding(TAX_SAVER, 3000, 3240)]),
        expect: 'Tax Saver row shows the full ₹3,240 including locked-in units, more than the ₹1,296 the withdraw flow offers.',
      },
    ],
  },
  {
    module: 'Portfolio & withdrawals',
    method: 'GET',
    path: '/api/v1/wealth/transactions',
    title: 'Transaction history',
    variants: [
      {
        id: 'empty',
        label: 'No transactions',
        status: 200,
        body: transactionsPage({ history: [], page: 1, pageSize: 100 }),
        expect: 'History shows its empty state with the start-SIP prompt; the same body comes back when history cannot be loaded.',
      },
      {
        id: 'all-statuses',
        label: 'Every row status in one page',
        status: 200,
        body: transactionsPage({ history: ALL_STATUS_HISTORY, page: 1, pageSize: 100 }),
        expect:
          'History lists 15 October rows with every chip: Scheduled (SIP and one-time), Payment received, Invested, Processing, Failed with reason, Cancelled, Reversed and Processed withdrawals.',
      },
      {
        id: 'page-1-has-more',
        label: 'First page of a long history',
        status: 200,
        body: transactionsPage({ history: LONG_SIP_HISTORY, page: 1, pageSize: 100 }),
        expect: 'History renders 100 invested rows and requests page=2 because meta.hasMore is true.',
      },
      {
        id: 'page-2-last',
        label: 'Last page of a long history',
        status: 200,
        body: transactionsPage({ history: LONG_SIP_HISTORY, page: 2, pageSize: 100 }),
        expect: 'Page 2 adds the last 4 rows and History stops paging because meta.hasMore is false.',
      },
      {
        id: 'month-filter',
        label: 'October month card',
        status: 200,
        body: transactionsPage({ history: ALL_STATUS_HISTORY, page: 1, pageSize: 20, month: '2026-10' }),
        expect: 'The October month card loads all 15 rows from ?month=2026-10 in one page (meta.month is echoed).',
      },
      {
        id: 'month-has-more',
        label: 'September month card, first page',
        status: 200,
        body: transactionsPage({ history: LONG_SIP_HISTORY, page: 1, pageSize: 20, month: '2026-09' }),
        expect: 'The September month card shows 20 of its 21 rows and fetches page 2 for the rest.',
      },
      {
        id: 'invalid-month',
        label: 'Bad month parameter',
        status: 400,
        body: badRequest('month must be in YYYY-MM format'),
        expect: 'The month card shows “Couldn’t load this month’s transactions.” with Try again.',
      },
      {
        id: 'invalid-page',
        label: 'Page below 1',
        status: 422,
        body: unprocessable({ page: 'page must not be less than 1' }),
        expect: 'History shows “Could not load transactions” with Retry, or “Couldn’t load older transactions.” when paging.',
      },
      {
        id: 'invalid-page-size',
        label: 'Page size above 100',
        status: 422,
        body: unprocessable({ pageSize: 'pageSize must not be greater than 100' }),
        expect: 'History shows “Could not load transactions” with Retry, or “Couldn’t load older transactions.” when paging.',
      },
    ],
  },
  {
    module: 'Portfolio & withdrawals',
    method: 'GET',
    path: '/api/v1/wealth/transactions/:transactionId',
    title: 'Transaction detail',
    variants: [
      {
        id: 'sip-scheduled',
        label: 'SIP installment due today',
        status: 200,
        body: purchaseDetail(P_SIP_SCHEDULED),
        expect: 'Scheduled chip, headline “We’re collecting ₹2,000 today” and an “Awaiting confirmation from your bank” first step.',
      },
      {
        id: 'lumpsum-scheduled',
        label: 'One-time payment awaiting approval',
        status: 200,
        body: purchaseDetail(P_LUMPSUM_SCHEDULED),
        expect: 'Scheduled chip, headline “Complete your ₹5,000 payment” and a first step asking to approve the request in the bank app.',
      },
      {
        id: 'sip-payment-received',
        label: 'SIP payment received',
        status: 200,
        body: purchaseDetail(P_RECEIVED),
        expect: 'Payment received chip, headline “Received ₹500”, first step done and “Your ₹500 is getting invested” pending by 13 Oct.',
      },
      {
        id: 'sip-invested',
        label: 'SIP installment invested',
        status: 200,
        body: purchaseDetail(P_INVESTED),
        expect: 'Invested chip, all three steps done, and details show 20.851 units, NAV 23.9789 dated 06 Oct 2026 and folio 91234567/01.',
      },
      {
        id: 'sip-failed-insufficient-funds',
        label: 'SIP failed, not enough bank balance',
        status: 200,
        body: purchaseDetail(P_FAILED_BALANCE),
        expect:
          'Failed chip, headline “Not enough balance in your bank”, failed first step and a What to do next card about keeping enough balance.',
      },
      {
        id: 'failed-unmapped-reason',
        label: 'SIP failed with an unknown bank reason',
        status: 200,
        body: purchaseDetail(P_FAILED_UNMAPPED),
        expect:
          'Failed chip with the generic headline “We couldn’t collect the money — your bank didn’t complete the payment” and “Try again in a little while, or talk to us.”',
      },
      {
        id: 'lumpsum-failed-after-debit',
        label: 'One-time payment debited, order failed',
        status: 200,
        body: purchaseDetail(P_FAILED_AFTER_DEBIT),
        expect: 'Failed chip, headline “The fund house did not receive the payment” and a What to do next card saying the debit will be refunded.',
      },
      {
        id: 'lumpsum-money-returning',
        label: 'One-time payment being refunded',
        status: 200,
        body: purchaseDetail(P_RETURNING),
        expect: 'Failed chip, headline “We’re returning your ₹2,000” and a card saying the money reaches the bank in 3–5 working days.',
      },
      {
        id: 'lumpsum-cancelled',
        label: 'One-time payment cancelled',
        status: 200,
        body: purchaseDetail(P_CANCELLED),
        expect: 'Cancelled chip with every step skipped; core-server still sends the headline “Complete your ₹1,000 payment”.',
      },
      {
        id: 'sip-reversed',
        label: 'SIP installment reversed',
        status: 200,
        body: purchaseDetail(P_REVERSED),
        expect:
          'Reversed red chip with steps 2 and 3 skipped; core-server sends the headline “We’re collecting ₹500 today” for reversed installments.',
      },
      {
        id: 'purchase-not-found',
        label: 'Purchase not found',
        status: 404,
        body: notFound(`Transaction not found: ${P_RECEIVED.id}`),
        expect: 'Detail shows “Transaction unavailable · This transaction is no longer available on your account.” with no Retry.',
      },
      {
        id: 'no-investment-account',
        label: 'Purchase lookup without investment account',
        status: 404,
        body: notFound('Investment account not found for user'),
        expect: 'Detail shows “Transaction unavailable” with no Retry.',
      },
      {
        id: 'withdrawal-queued',
        label: 'Withdrawal waiting for next trading day',
        status: 200,
        body: withdrawalDetail(W_QUEUED),
        expect: 'Status “Withdrawal requested · Awaiting fund house” with “Goes to the fund house on” 13 Oct and usual payout by 16 Oct 2026.',
      },
      {
        id: 'withdrawal-placed',
        label: 'Withdrawal placed today',
        status: 200,
        body: withdrawalDetail(W_PLACED),
        expect: 'Status “Withdrawal placed · Sent to the fund house” (Today on 12 Oct) with usual payout by 15 Oct 2026.',
      },
      {
        id: 'withdrawal-processing',
        label: 'Withdrawal with the fund house',
        status: 200,
        body: withdrawalDetail(W_PROCESSING),
        expect: 'Status “Withdrawal in progress · Processing”, the processing step is current and payout is expected by 14 Oct 2026.',
      },
      {
        id: 'withdrawal-due-today',
        label: 'Withdrawal on its usual payout day',
        status: 200,
        body: withdrawalDetail(W_DUE_TODAY),
        expect: 'Withdrawal in progress with five timeline steps; the credited step is current because 12 Oct is the usual payout day.',
      },
      {
        id: 'withdrawal-late',
        label: 'Withdrawal past usual payout day',
        status: 200,
        body: withdrawalDetail(W_LATE),
        expect: 'Badge “Taking longer than usual”, payout row “Payout expected by 13 Oct 2026” and the latest-expected step current.',
      },
      {
        id: 'withdrawal-overdue',
        label: 'Withdrawal past latest payout day',
        status: 200,
        body: withdrawalDetail(W_OVERDUE),
        expect: 'Badge “Taking longer than usual” with “Payout expected by 9 Oct 2026”, a date that has already passed.',
      },
      {
        id: 'withdrawal-paid-out',
        label: 'Withdrawal paid out',
        status: 200,
        body: withdrawalDetail(W_PAID),
        expect: 'Status “Paid out to your bank · Paid out” with 61.067 units sold, sale NAV, ₹1,499.99 proceeds and the paid-out time.',
      },
      {
        id: 'withdrawal-paid-out-late',
        label: 'Withdrawal paid after usual day',
        status: 200,
        body: withdrawalDetail(W_PAID_LATE),
        expect: 'Paid out screen whose last timeline step is “Credited to your account” in the latest-expected slot.',
      },
      {
        id: 'withdrawal-partly-paid-out',
        label: 'Withdrawal partly paid out',
        status: 200,
        body: withdrawalDetail(W_PARTLY),
        expect: 'Status “Partly paid out · Some folios were not paid out” with two folio cards: ₹1,000 paid out and ₹500 not accepted.',
      },
      {
        id: 'not-accepted-insufficient-balance',
        label: 'Not accepted, folio balance too low',
        status: 200,
        body: withdrawalDetail(W_NOT_ACCEPTED),
        expect:
          'Status “Fund house didn\'t accept it · Nothing was sold” with “Not enough balance in your folio to withdraw” and “Check your holdings and withdraw a smaller amount.”',
      },
      {
        id: 'not-accepted-lock-in',
        label: 'Not accepted, units in lock-in',
        status: 200,
        body: withdrawalDetail(W_LOCK_IN),
        expect: 'Not-accepted screen with “These units are still under lock-in” and “Withdraw after the lock-in period ends.”',
      },
      {
        id: 'not-accepted-other',
        label: 'Not accepted, other fund house reason',
        status: 200,
        body: withdrawalDetail(W_REJECTED_OTHER),
        expect: 'Not-accepted screen with the fallback copy saying nothing was sold, the amount is back in Total value and they can try again.',
      },
      {
        id: 'withdrawal-reversed',
        label: 'Withdrawal reversed',
        status: 200,
        body: withdrawalDetail(W_REVERSED),
        expect: 'Status “Withdrawal reversed · Needs your attention” with the credited step marked failed.',
      },
      {
        id: 'withdrawal-other-holdings',
        label: 'Withdrawal from Other holdings',
        status: 200,
        body: withdrawalDetail(W_OTHER_HOLDINGS),
        expect: 'Withdrawal placed from Other holdings; the To row shows “Registered payout bank” because no bank is linked.',
      },
      {
        id: 'legacy-redemption',
        label: 'Older redemption without withdrawal id',
        status: 200,
        body: withdrawalDetail(W_LEGACY),
        expect: 'Paid-out withdrawal from Other holdings with withdrawalId null and no bank shown.',
      },
      {
        id: 'withdrawal-not-found',
        label: 'Withdrawal not found or awaiting OTP',
        status: 404,
        body: notFound('Transaction not found: WDR10000001'),
        expect: 'Detail shows “Transaction unavailable” with no Retry; an unverified withdrawal returns this too.',
      },
    ],
  },
  {
    module: 'Portfolio & withdrawals',
    method: 'GET',
    path: '/api/v1/wealth/folios',
    title: 'Withdrawable folios',
    variants: [
      {
        id: 'empty',
        label: 'Nothing to withdraw',
        status: 200,
        body: { folios: [] },
        expect:
          'Withdraw overview shows ₹0 available and the start-SIP empty state (or the investments still getting invested as non-selectable sources).',
      },
      {
        id: 'single',
        label: 'One folio in one SIP',
        status: 200,
        body: { folios: [folio(FOLIO_MAIN, SIP_DAILY, 10850.25)] },
        expect: 'Withdraw overview shows ₹10,850.25 available from one source labelled “₹500 daily SIP · Emergency fund”.',
      },
      {
        id: 'two-folios-one-investment',
        label: 'Two folios in the same SIP',
        status: 200,
        body: { folios: [folio(FOLIO_MAIN, SIP_DAILY, 10850.25), folio(FOLIO_SECOND, SIP_DAILY, 520)] },
        expect: 'One source with ₹11,370.25 available; amounts above ₹10,850.25 are split across both folios, largest first.',
      },
      {
        id: 'multiple-investments',
        label: 'Two SIPs and other holdings',
        status: 200,
        body: {
          folios: [
            folio(FOLIO_MAIN, SIP_DAILY, 10850.25),
            folio(FOLIO_LIQUID, SIP_MONTHLY, 6125.4),
            folio(FOLIO_OTHER, null, 1200),
          ],
        },
        expect: 'Three sources (daily SIP, monthly SIP and Other holdings) totalling ₹18,175.65 available to withdraw.',
      },
      {
        id: 'other-holdings-only',
        label: 'Only other holdings',
        status: 200,
        body: { folios: [folio(FOLIO_OTHER, null, 1200)] },
        expect: 'One “Other holdings” source with ₹1,200 available; the preview is then requested without investmentOrderId.',
      },
      {
        id: 'locked-in',
        label: 'ELSS with lock-in units',
        status: 200,
        body: { folios: [folio(FOLIO_MAIN, SIP_DAILY, 10850.25), folio(FOLIO_ELSS, SIP_ELSS, 1296)] },
        expect: 'The ELSS source offers only ₹1,296 of redeemable units next to the ₹10,850.25 Smart Basket source.',
      },
    ],
  },
  {
    module: 'Portfolio & withdrawals',
    method: 'GET',
    path: '/api/v1/wealth/withdrawals/preview',
    title: 'Withdrawal preview',
    variants: [
      {
        id: 'trades-today',
        label: 'Sells at today’s price',
        status: 200,
        body: preview(PAYOUT_BANK, '2026-10-12', true, '2026-10-15', '2026-10-19'),
        expect:
          'Confirm screen shows Sold at “Today\'s price”, usually paid out by 15 Oct 2026, latest 19 Oct 2026 and Credited to Sample Bank xxxx4321.',
      },
      {
        id: 'after-cutoff',
        label: 'After 3 pm, sells next trading day',
        status: 200,
        body: preview(PAYOUT_BANK, '2026-10-13', false, '2026-10-16', '2026-10-21'),
        expect: 'Sold at “Price of 13 Oct 2026”, usually paid out by 16 Oct 2026 and latest 21 Oct 2026 (Dussehra skipped).',
      },
      {
        id: 'weekend',
        label: 'Placed on a weekend',
        status: 200,
        body: preview(PAYOUT_BANK, '2026-10-12', false, '2026-10-15', '2026-10-19'),
        expect: 'Placed on Saturday 10 Oct: Sold at “Price of 12 Oct 2026”, usually paid out by 15 Oct 2026 and latest 19 Oct 2026.',
      },
      {
        id: 'no-payout-bank',
        label: 'No linked payout bank',
        status: 200,
        body: preview(null, '2026-10-12', true, '2026-10-15', '2026-10-19'),
        expect: 'Same dates as a same-day trade but no Credited to row (Other holdings or an order without a bank).',
      },
    ],
  },
  {
    module: 'Portfolio & withdrawals',
    method: 'POST',
    path: '/api/v1/wealth/withdrawals',
    title: 'Place withdrawal',
    variants: [
      {
        id: 'success',
        label: 'Withdrawal created, OTP sent',
        status: 200,
        body: { withdrawalId: 'WDR10000001', requestId: REQUEST_ID },
        expect: 'Confirm screen stores the withdrawal and request ids and opens the OTP screen.',
      },
      {
        id: 'invalid-amount',
        label: 'Validation error on folio amount',
        status: 422,
        body: unprocessable({ folios: { '0': { amount: 'amount must be a positive number' } } }),
        expect: 'Confirm screen shows “Couldn\'t start this withdrawal. Please try again.”',
      },
      {
        id: 'mobile-missing',
        label: 'No mobile number on profile',
        status: 400,
        body: badRequest('Mobile number is required on your profile to receive the withdrawal OTP'),
        expect: 'Confirm screen shows “Couldn\'t start this withdrawal. Please try again.”',
      },
      {
        id: 'order-not-found',
        label: 'Investment order not found',
        status: 404,
        body: notFound(`Investment order not found: ${SIP_DAILY}`),
        expect: 'Confirm screen shows “Couldn\'t start this withdrawal. Please try again.”',
      },
      {
        id: 'duplicate-folio',
        label: 'Same folio sent twice',
        status: 400,
        body: badRequest('A folio can appear only once in a withdrawal'),
        expect: 'Confirm screen shows “Couldn\'t start this withdrawal. Please try again.”',
      },
      {
        id: 'no-holdings-account',
        label: 'No FP account to read holdings',
        status: 404,
        body: notFound(`Investment account old ID not found for user: ${USER_ID}`),
        expect: 'Confirm screen shows “Couldn\'t start this withdrawal. Please try again.”',
      },
      {
        id: 'folio-not-in-investment',
        label: 'Folio does not belong to this investment',
        status: 400,
        body: badRequest(`Folio ${FOLIO_MAIN} can't be withdrawn from this investment`),
        expect: 'Shows “The amount you can withdraw just changed. Check it and try again.” and refetches folios.',
      },
      {
        id: 'amount-above-available',
        label: 'Amount above live withdrawable',
        status: 400,
        body: badRequest(`Folio ${FOLIO_MAIN} has ₹10,612.80 to withdraw`),
        expect: 'Shows “The amount you can withdraw just changed. Check it and try again.” and refetches folios.',
      },
      {
        id: 'more-than-one-fund',
        label: 'Folios from two funds',
        status: 400,
        body: badRequest('A withdrawal can only come from one fund'),
        expect: 'Shows “A withdrawal can come from one fund only. Try a smaller amount.”',
      },
      {
        id: 'fund-not-found',
        label: 'Fund missing for folio ISIN',
        status: 404,
        body: notFound(`Fund not found for ISIN ${SMART_BASKET.isin}`),
        expect: 'Confirm screen shows “Couldn\'t start this withdrawal. Please try again.”',
      },
      {
        id: 'no-investment-account',
        label: 'No FP investment account',
        status: 404,
        body: notFound('Investment account not found for user'),
        expect: 'Confirm screen shows “Couldn\'t start this withdrawal. Please try again.” (an invisible unverified withdrawal is left behind).',
      },
      {
        id: 'otp-rate-limit',
        label: 'Too many OTPs requested',
        status: 400,
        body: otpError('OTP_RATE_LIMIT_EXCEEDED', 'Too many OTP requests. Please try again later.'),
        expect: 'Shows “We couldn\'t confirm this withdrawal. Please wait 10 minutes before trying again.”',
      },
      {
        id: 'otp-delivery-failed',
        label: 'OTP SMS could not be sent',
        status: 400,
        body: otpError('OTP_DELIVERY_FAILED', 'Failed to send OTP'),
        expect: 'Shows “We couldn\'t confirm this withdrawal. Please wait 10 minutes before trying again.”',
      },
    ],
  },
  {
    module: 'Portfolio & withdrawals',
    method: 'POST',
    path: '/api/v1/wealth/withdrawals/:withdrawalId/otp',
    title: 'Resend withdrawal OTP',
    variants: [
      {
        id: 'success',
        label: 'New OTP sent',
        status: 200,
        body: { requestId: RESENT_REQUEST_ID },
        expect: 'OTP screen stores the new requestId, clears the code, resets attempts and restarts the resend timer.',
      },
      {
        id: 'not-found',
        label: 'Withdrawal not found',
        status: 404,
        body: notFound('Withdrawal not found: WDR10000001'),
        expect: 'OTP screen shows “Couldn\'t resend the code. Please try again.”',
      },
      {
        id: 'already-placed',
        label: 'Withdrawal already verified',
        status: 409,
        body: conflict('This withdrawal is already placed'),
        expect: 'OTP screen opens the withdrawal status screen instead of resending.',
      },
      {
        id: 'mobile-missing',
        label: 'No mobile number on profile',
        status: 400,
        body: badRequest('Mobile number is required on your profile to receive the withdrawal OTP'),
        expect: 'OTP screen shows “Couldn\'t resend the code. Please try again.”',
      },
      {
        id: 'otp-rate-limit',
        label: 'Too many OTPs requested',
        status: 400,
        body: otpError('OTP_RATE_LIMIT_EXCEEDED', 'Too many OTP requests. Please try again later.'),
        expect: 'OTP screen shows “Too many requests. Please wait a moment and try again.”',
      },
      {
        id: 'otp-delivery-failed',
        label: 'OTP SMS could not be sent',
        status: 400,
        body: otpError('OTP_DELIVERY_FAILED', 'Failed to send OTP'),
        expect: 'OTP screen shows “Could not send the code. Please try again.”',
      },
    ],
  },
  {
    module: 'Portfolio & withdrawals',
    method: 'POST',
    path: '/api/v1/wealth/withdrawals/:withdrawalId/verify',
    title: 'Verify withdrawal OTP',
    variants: [
      {
        id: 'success-placed',
        label: 'Verified, sells today',
        status: 200,
        body: withdrawalDetail(W_PLACED),
        expect: 'App caches this detail, refreshes money data and opens WDR10000001 showing “Withdrawal placed · Sent to the fund house”.',
      },
      {
        id: 'success-queued',
        label: 'Verified, sells next trading day',
        status: 200,
        body: withdrawalDetail(W_VERIFIED_QUEUED),
        expect: 'App opens WDR10000001 showing “Withdrawal requested · Awaiting fund house” for 13 Oct.',
      },
      {
        id: 'not-found',
        label: 'Withdrawal not found',
        status: 404,
        body: notFound('Withdrawal not found: WDR10000001'),
        expect: 'OTP screen shows “Couldn\'t verify this code. Please try again.” and clears the code.',
      },
      {
        id: 'already-placed',
        label: 'Withdrawal already verified',
        status: 409,
        body: conflict('This withdrawal is already placed'),
        expect: 'OTP screen opens the withdrawal status screen as if the code had just been accepted.',
      },
      {
        id: 'profile-incomplete',
        label: 'Email or mobile missing on profile',
        status: 400,
        body: badRequest('Email and mobile are required on your profile to place a withdrawal'),
        expect: 'OTP screen shows “Couldn\'t verify this code. Please try again.”',
      },
      {
        id: 'not-withdrawal-otp',
        label: 'Request id is not a withdrawal OTP',
        status: 400,
        body: badRequest('This OTP was not sent for a withdrawal'),
        expect: 'OTP screen shows “Couldn\'t verify this code. Please try again.”',
      },
      {
        id: 'invalid-otp',
        label: 'Wrong code',
        status: 400,
        body: otpError('INVALID_OTP', 'Invalid OTP'),
        expect: 'OTP screen shows “Incorrect code: Double-check the SMS and re-enter.” and counts one failed attempt.',
      },
      {
        id: 'otp-already-used',
        label: 'Code already used',
        status: 400,
        body: otpError('OTP_ALREADY_USED', 'OTP already used'),
        expect: 'OTP screen shows “This code was already used. Request a fresh one.” and locks the input.',
      },
      {
        id: 'otp-max-attempts',
        label: 'Too many wrong codes',
        status: 400,
        body: otpError('OTP_MAX_ATTEMPTS_EXCEEDED', 'Maximum verification attempts exceeded. Please request a new OTP.'),
        expect: 'OTP screen shows “Too many wrong tries. Request a new code.” and locks the input.',
      },
      {
        id: 'otp-expired',
        label: 'Code expired or replaced by resend',
        status: 400,
        body: otpError('OTP_EXPIRED', 'OTP has expired'),
        expect: 'OTP screen shows “Code expired. Tap resend below to get a fresh one.” and locks the input.',
      },
      {
        id: 'invalid-request-id',
        label: 'Request id is not a UUID',
        status: 422,
        body: unprocessable({ requestId: 'requestId must be a UUID' }),
        expect: 'OTP screen shows “Couldn\'t verify this code. Please try again.”',
      },
    ],
  },
];
