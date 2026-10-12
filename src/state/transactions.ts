import { fundById } from '../fixtures/funds.ts';
import { addDays, displayDay, istDay, shortDay } from './dates.ts';
import { round2, rupees } from './money.ts';
import { state, type Order, type Purchase, type Withdrawal, type WithdrawalPart, type WithdrawalPhase } from './store.ts';

const LABELS: Record<string, [string, string]> = {
  scheduled: ['Scheduled', 'info'],
  payment_received: ['Payment received', 'info'],
  invested: ['Invested', 'success'],
  processing: ['Processing', 'info'],
  submitted: ['Processing', 'info'],
  successful: ['Processed', 'success'],
  failed: ['Failed', 'error'],
  cancelled: ['Cancelled', 'info'],
  reversed: ['Reversed', 'error'],
};

const PURCHASE_STATUS: Record<Purchase['state'], string> = {
  scheduled: 'scheduled',
  paid: 'payment_received',
  invested: 'invested',
  failed: 'failed',
};

const FAILURE_COPY = {
  reason: 'Not enough balance in your bank',
  body: 'Keep enough balance in your account before your next installment.',
};

const WITHDRAWAL_FAILURE = {
  reason: 'The fund house didn’t accept this withdrawal',
  body: 'Nothing was sold, so the amount is back in your Total value. You can try again.',
};

type PartView = WithdrawalPhase | 'queued';
type WithdrawalView = PartView | 'partly_paid_out';

const OPEN_PHASES: WithdrawalView[] = ['queued', 'placed', 'processing'];

function partPhase(w: Withdrawal, part: WithdrawalPart): PartView {
  return part.phase === 'placed' && w.tradeDate > istDay() ? 'queued' : part.phase;
}

function orderOf(id: string | null): Order | undefined {
  return state.orders.find((o) => o.id === id);
}

function bankOf(order: Order | undefined) {
  const bank = state.banks.find((b) => b.id === order?.bankId);
  return { bankName: bank?.bankName ?? null, accountLast4: bank ? bank.accountNumber.slice(-4) : null };
}

function fundOf(fundId: string | undefined) {
  const fund = fundId ? fundById(fundId) : undefined;
  return {
    fundId: fund?.fundId ?? null,
    fundName: fund ? (fund.alias ?? fund.name) : null,
    isin: fund?.isin ?? null,
    amcs: fund ? [fund.amc] : [],
  };
}

function folioFor(orderId: string): string | null {
  return state.folios.find((f) => f.orderId === orderId)?.folioNumber ?? null;
}

export function withdrawalPhase(w: Withdrawal): WithdrawalView {
  const open = w.parts.map((p) => partPhase(w, p)).find((phase) => OPEN_PHASES.includes(phase));
  if (open) return open;
  const paid = w.parts.filter((p) => p.phase === 'paid_out').length;
  if (paid === w.parts.length) return 'paid_out';
  if (paid > 0) return 'partly_paid_out';
  if (w.parts.some((p) => p.phase === 'reversed')) return 'reversed';
  return 'not_accepted';
}

function withdrawalStatus(phase: WithdrawalView): string {
  if (OPEN_PHASES.includes(phase)) return 'submitted';
  if (phase === 'paid_out' || phase === 'partly_paid_out') return 'successful';
  if (phase === 'not_accepted') return 'failed';
  return 'reversed';
}

function isLate(w: Withdrawal, phase: WithdrawalView): boolean {
  return OPEN_PHASES.includes(phase) && istDay() > w.usuallyPaidOutBy;
}

function purchaseDescription(p: Purchase): string | null {
  if (p.state === 'scheduled') {
    return p.kind === 'sip' ? 'Awaiting confirmation from your bank today.' : 'Complete your payment to invest.';
  }
  if (p.state === 'paid') {
    return p.expectedAllotmentAt
      ? `Payment received · getting invested by ${displayDay(p.expectedAllotmentAt)}.`
      : 'Payment received · getting invested.';
  }
  if (p.state === 'invested') return 'Invested and showing in your portfolio.';
  return p.failureReason ?? 'We couldn’t process this investment. Any amount debited will be refunded.';
}

function withdrawalDescription(w: Withdrawal, phase: WithdrawalView): string | null {
  const status = withdrawalStatus(phase);
  if (status === 'submitted') return `You will get money by ${displayDay(isLate(w, phase) ? w.latestBy : w.usuallyPaidOutBy)}.`;
  if (status === 'successful') {
    return 'We have processed your withdrawal to your bank account. The money reaches you in 1-2 working days.';
  }
  if (status === 'failed') return 'We couldn’t process this withdrawal. Your units remain invested.';
  return null;
}

function purchaseRow(p: Purchase) {
  const order = orderOf(p.orderId);
  const fund = fundOf(order?.fundId);
  const status = PURCHASE_STATUS[p.state];
  const [statusLabel, tone] = LABELS[status];
  return {
    id: p.id,
    investmentOrderId: p.orderId,
    redemptionOrderId: null,
    amount: p.amount,
    type: 'investment',
    orderKind: p.kind,
    isin: fund.isin,
    fundName: fund.fundName,
    date: p.scheduledOn ?? p.createdAt,
    status,
    statusLabel,
    tone,
    description: purchaseDescription(p),
    failureCode: null,
    failureReason: p.state === 'failed' ? p.failureReason : null,
    expectedAllotmentAt: p.state === 'paid' ? p.expectedAllotmentAt : null,
    sortAt: p.createdAt,
  };
}

function withdrawalRow(w: Withdrawal) {
  const phase = withdrawalPhase(w);
  const status = withdrawalStatus(phase);
  const [statusLabel, tone] = LABELS[status];
  const fund = fundOf(w.fundId);
  return {
    id: w.id,
    investmentOrderId: w.orderId,
    redemptionOrderId: null,
    amount: round2(w.parts.reduce((t, p) => t + p.amount, 0)),
    type: 'withdrawal',
    orderKind: 'withdrawal',
    isin: fund.isin,
    fundName: fund.fundName,
    date: w.createdAt,
    status,
    statusLabel,
    tone,
    description: withdrawalDescription(w, phase),
    failureCode: null,
    failureReason: null,
    expectedAllotmentAt: null,
    sortAt: w.createdAt,
  };
}

function rowTime(date: string): number {
  return Date.parse(date.length === 10 ? `${date}T00:00:00.000Z` : date);
}

function rowMonth(date: string): string {
  return date.length === 10 ? date.slice(0, 7) : istDay(new Date(date)).slice(0, 7);
}

export function allTransactionRows() {
  const today = istDay();
  const live = new Set(state.orders.filter((o) => !o.deleted).map((o) => o.id));
  const purchases = state.purchases
    .filter((p) => live.has(p.orderId) && !(p.scheduledOn && p.scheduledOn > today))
    .map(purchaseRow);
  const withdrawals = state.withdrawals.filter((w) => w.status === 'verified').map(withdrawalRow);
  return [...purchases, ...withdrawals].sort(
    (a, b) => rowTime(b.date) - rowTime(a.date) || b.sortAt.localeCompare(a.sortAt),
  );
}

export function transactionPage(page: number, pageSize: number, month?: string) {
  const all = allTransactionRows();
  const counts = new Map<string, number>();
  for (const row of all) counts.set(rowMonth(row.date), (counts.get(rowMonth(row.date)) ?? 0) + 1);
  const months = [...counts.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 6)
    .map(([m, count]) => ({ month: m, count }));
  const scoped = month ? all.filter((r) => rowMonth(r.date) === month) : all;
  const offset = (page - 1) * pageSize;
  const data = scoped.slice(offset, offset + pageSize).map(({ sortAt: _sortAt, ...row }) => row);
  const meta: Record<string, unknown> = {
    page,
    pageSize,
    totalPages: Math.ceil(scoped.length / pageSize),
    hasMore: offset + data.length < scoped.length,
    months,
  };
  if (month) meta.month = month;
  return { data, total: scoped.length, meta };
}

function step(key: string, label: string, stateName: string, at: string | null, subtitle: string | null, isCurrent = false) {
  return { key, label, state: stateName, at, subtitle, isCurrent };
}

function purchaseTimeline(p: Purchase, bankName: string | null) {
  const amount = rupees(p.amount);
  const failed = p.state === 'failed';
  const paid = p.state === 'paid' || p.state === 'invested';
  const first = failed
    ? step('payment_received', `Your bank didn’t complete the ${amount} payment`, 'failed', p.createdAt, bankName)
    : paid
      ? step('payment_received', `Received ${amount}`, 'done', p.debitedAt, null)
      : p.kind === 'lumpsum'
        ? step('payment_received', 'Awaiting your payment', 'pending', null, `Approve the ${amount} request in your bank app to continue`)
        : step('payment_received', 'Awaiting confirmation from your bank', 'pending', null, `${amount} · ${bankName ?? 'Bank'} autopay`);
  const boughtBy = p.expectedAllotmentAt ? shortDay(addDays(p.expectedAllotmentAt.slice(0, 10), -1)) : null;
  const second =
    p.state === 'invested'
      ? step('units_allotting', `Your ${amount} is invested`, 'done', p.investedAt, null)
      : failed
        ? step('units_allotting', `The fund house couldn’t invest your ${amount}`, 'skipped', null, null)
        : paid
          ? step('units_allotting', `Your ${amount} is getting invested`, 'pending', null, `The fund house usually takes 1–2 business days · by ${boughtBy}`)
          : step('units_allotting', `Your ${amount} will be invested by the fund house`, 'pending', null, null);
  const third =
    p.state === 'invested'
      ? step('units_allotted', 'It’s in your portfolio', 'done', p.investedAt, null)
      : failed
        ? step('units_allotted', 'Nothing was invested this time', 'skipped', null, null)
        : step('units_allotted', 'It’ll show in your portfolio', 'pending', null, p.expectedAllotmentAt ? `By ${shortDay(p.expectedAllotmentAt)}` : null);
  return [first, second, third];
}

function purchaseHeadline(p: Purchase): string {
  const amount = rupees(p.amount);
  if (p.state === 'failed') return p.failureReason ?? `We couldn’t collect your ${amount}`;
  if (p.state === 'invested') return 'Your money is invested';
  if (p.state === 'paid') return `Received ${amount}`;
  return p.kind === 'lumpsum' ? `Complete your ${amount} payment` : `We’re collecting ${amount} today`;
}

function purchaseAction(p: Purchase): [string | null, string | null] {
  if (p.state === 'failed') return ['What to do next', FAILURE_COPY.body];
  if (p.state === 'paid') {
    return ['Payment received · No action needed', p.expectedAllotmentAt ? `Getting invested · by ${displayDay(p.expectedAllotmentAt)}` : null];
  }
  if (p.state === 'scheduled') {
    return [p.kind === 'lumpsum' ? 'Action needed · Approve the payment request' : 'Collecting payment · No action needed', null];
  }
  return [null, null];
}

const VERBS: Record<Purchase['state'], string> = { failed: 'attempted', scheduled: 'scheduled', invested: 'invested', paid: 'paid' };

export function purchaseDetail(p: Purchase) {
  const order = orderOf(p.orderId);
  const fund = fundOf(order?.fundId);
  const bank = bankOf(order);
  const status = PURCHASE_STATUS[p.state];
  const [statusLabel, tone] = LABELS[status];
  const [actionTitle, actionBody] = purchaseAction(p);
  const invested = p.state === 'invested';
  return {
    id: p.id,
    investmentOrderId: p.orderId,
    redemptionOrderId: null,
    amount: p.amount,
    type: 'investment',
    orderKind: p.kind,
    frequencyLabel: p.kind === 'sip' && order?.frequency ? (order.frequency === 'daily' ? 'Daily' : 'Monthly') : null,
    status,
    statusLabel,
    tone,
    headline: purchaseHeadline(p),
    actionTitle,
    actionBody,
    subText: `${rupees(p.amount)} ${VERBS[p.state]} ${displayDay(p.createdAt)}.`,
    moneyDebited: p.state === 'paid' || invested,
    retryable: false,
    cta: null,
    failureCode: null,
    failureReason: p.state === 'failed' ? p.failureReason : null,
    fundId: fund.fundId,
    fundName: fund.fundName,
    isin: fund.isin,
    folioNumber: invested ? folioFor(p.orderId) : null,
    amcs: fund.amcs,
    txnId: p.id,
    bankName: bank.bankName,
    accountLast4: bank.accountLast4,
    paymentMethod: p.kind === 'sip' ? 'mandate' : null,
    allottedUnits: invested ? p.units : null,
    purchasedPrice: invested ? p.nav : null,
    purchasedAmount: invested ? p.amount : null,
    tradedOn: invested && p.investedAt ? istDay(new Date(p.investedAt)) : null,
    expectedAllotmentAt: p.state === 'paid' ? p.expectedAllotmentAt : null,
    timeline: purchaseTimeline(p, bank.bankName),
  };
}

function withdrawalHeadline(w: Withdrawal, phase: WithdrawalView): string {
  if (phase === 'paid_out') return 'Paid out to your bank';
  if (phase === 'partly_paid_out') {
    const paid = w.parts.filter((p) => p.phase === 'paid_out').reduce((t, p) => t + p.amount, 0);
    const rest = w.parts.filter((p) => p.phase !== 'paid_out').reduce((t, p) => t + p.amount, 0);
    return `${rupees(round2(paid))} paid out, ${rupees(round2(rest))} not accepted`;
  }
  if (phase === 'not_accepted') return 'The fund house didn’t accept this withdrawal';
  if (phase === 'reversed') return 'This withdrawal was reversed';
  return `Expected by ${shortDay(isLate(w, phase) ? w.latestBy : w.usuallyPaidOutBy)}`;
}

function withdrawalTimeline(w: Withdrawal, phase: WithdrawalView) {
  const today = istDay();
  const open = OPEN_PHASES.includes(phase);
  const submittedAt = w.parts.map((p) => p.submittedAt).filter(Boolean).sort()[0] ?? null;
  const paidParts = w.parts.filter((p) => p.phase === 'paid_out');
  const late = isLate(w, phase);
  const beforeUsual = today < w.usuallyPaidOutBy;
  const notAccepted = phase === 'not_accepted';
  const steps = [
    step('requested', 'Requested', 'done', w.createdAt, null, open && !submittedAt && beforeUsual),
    notAccepted
      ? step('with_fund_house', 'With fund house', 'failed', null, null)
      : submittedAt
        ? step('with_fund_house', 'With fund house', 'done', submittedAt, null)
        : step('with_fund_house', 'With fund house', 'pending', null, `Goes to the fund house on ${shortDay(w.tradeDate)}`),
    notAccepted
      ? step('processing_to_bank', 'Processing to your bank', 'skipped', null, null)
      : paidParts.length
        ? step('processing_to_bank', 'Processing to your bank', 'done', paidParts[0].endedAt, `${paidParts[0].units.toFixed(3)} units sold at ₹${paidParts[0].nav.toFixed(2)}`)
        : step('processing_to_bank', 'Processing to your bank', 'pending', null, null, open && Boolean(submittedAt) && beforeUsual),
  ];
  if (notAccepted) return [...steps, step('credited', 'Usually credited to your account', 'skipped', null, null)];
  if (phase === 'reversed') return [...steps, step('credited', 'Usually credited to your account', 'failed', null, null)];
  if (paidParts.length) return [...steps, step('credited', 'Credited to your account', 'done', paidParts[0].endedAt, null)];
  if (late) return [...steps, step('latest_expected', 'Latest expected', 'pending', null, `By ${shortDay(w.latestBy)}`, true)];
  const credited = step('credited', 'Usually credited to your account', 'pending', null, `Expected by ${shortDay(w.usuallyPaidOutBy)}`, today === w.usuallyPaidOutBy);
  if (today === w.usuallyPaidOutBy) return [...steps, credited, step('latest_expected', 'Latest expected', 'pending', null, `By ${shortDay(w.latestBy)}`)];
  return [...steps, credited];
}

export function withdrawalDetail(w: Withdrawal) {
  const phase = withdrawalPhase(w);
  const status = withdrawalStatus(phase);
  const [statusLabel, tone] = LABELS[status];
  const order = orderOf(w.orderId);
  const fund = fundOf(w.fundId);
  const bank = bankOf(order);
  const late = isLate(w, phase);
  const open = OPEN_PHASES.includes(phase);
  const amount = round2(w.parts.reduce((t, p) => t + p.amount, 0));
  const paid = w.parts.filter((p) => p.phase === 'paid_out');
  const failed = phase === 'not_accepted';
  return {
    id: w.id,
    investmentOrderId: w.orderId,
    redemptionOrderId: null,
    amount,
    type: 'withdrawal',
    orderKind: 'withdrawal',
    frequencyLabel: null,
    status,
    statusLabel,
    tone,
    headline: withdrawalHeadline(w, phase),
    actionTitle: failed ? 'What to do next' : null,
    actionBody: failed ? WITHDRAWAL_FAILURE.body : null,
    subText: `${rupees(amount)} requested on ${shortDay(w.createdAt)}.`,
    moneyDebited: status === 'submitted' || status === 'successful' || status === 'reversed',
    retryable: false,
    cta: null,
    failureCode: null,
    failureReason: failed ? WITHDRAWAL_FAILURE.reason : null,
    fundId: fund.fundId,
    fundName: fund.fundName,
    isin: fund.isin,
    folioNumber: w.parts.length === 1 ? w.parts[0].folioNumber : null,
    amcs: fund.amcs,
    txnId: w.id,
    bankName: bank.bankName,
    accountLast4: bank.accountLast4,
    paymentMethod: null,
    allottedUnits: paid.length ? Number(paid.reduce((t, p) => t + p.units, 0).toFixed(6)) : null,
    purchasedPrice: paid[0]?.nav ?? null,
    purchasedAmount: paid.length ? round2(paid.reduce((t, p) => t + p.amount, 0)) : null,
    tradedOn: paid.length ? w.tradeDate : null,
    expectedAllotmentAt: open ? (late ? w.latestBy : w.usuallyPaidOutBy) : null,
    timeline: withdrawalTimeline(w, phase),
    withdrawalId: w.id,
    phase,
    isLate: late,
    tradeDate: w.tradeDate,
    usuallyPaidOutBy: w.usuallyPaidOutBy,
    latestBy: w.latestBy,
    parts: w.parts.map((p) => ({
      folioNumber: p.folioNumber,
      amount: p.amount,
      phase: partPhase(w, p),
      redeemedUnits: p.phase === 'paid_out' ? Number(p.units.toFixed(3)) : null,
      redeemedPrice: p.phase === 'paid_out' ? p.nav : null,
      redeemedAmount: p.phase === 'paid_out' ? p.amount : null,
      paidOutAt: p.phase === 'paid_out' ? p.endedAt : null,
      failureReason: p.phase === 'not_accepted' ? WITHDRAWAL_FAILURE.reason : null,
    })),
  };
}
