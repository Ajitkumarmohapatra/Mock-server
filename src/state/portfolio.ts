import { fundById } from '../fixtures/funds.ts';
import { addDays, isBusinessDay, istDay } from './dates.ts';
import { round2 } from './money.ts';
import { liveOrders, navOf, state, type Folio, type Order, type Purchase, type Withdrawal } from './store.ts';
import { withdrawalPhase } from './transactions.ts';

function sum(values: number[]): number {
  return values.reduce((total, v) => total + v, 0);
}

export function folioValue(folio: Folio) {
  const nav = navOf(folio.fundId);
  const redeemableUnits = Math.max(folio.units - folio.lockedUnits, 0);
  return {
    invested: folio.invested,
    current: folio.units * nav,
    redeemableInvested: folio.units > 0 ? (folio.invested * redeemableUnits) / folio.units : 0,
    redeemableCurrent: redeemableUnits * nav,
  };
}

export function pendingPurchases(orderId?: string): Purchase[] {
  const live = new Set(liveOrders().map((o) => o.id));
  return state.purchases
    .filter((p) => p.state === 'paid' && live.has(p.orderId) && (!orderId || p.orderId === orderId))
    .sort((a, b) => (a.expectedAllotmentAt ?? '').localeCompare(b.expectedAllotmentAt ?? ''));
}

export function pendingRow(p: Purchase) {
  const order = state.orders.find((o) => o.id === p.orderId);
  const fund = order ? fundById(order.fundId) : undefined;
  return {
    purchaseId: p.id,
    investmentOrderId: p.orderId,
    amount: p.amount,
    debitedOn: p.debitedAt ?? p.scheduledOn ?? p.createdAt,
    fundId: order?.fundId ?? null,
    fundName: fund ? (fund.alias ?? fund.name) : null,
    isin: fund?.isin ?? null,
    orderKind: p.kind,
    frequency: p.kind === 'sip' ? (order?.frequency ?? null) : null,
    expectedAllotmentAt: p.expectedAllotmentAt,
  };
}

export function orderValues(order: Order) {
  const folios = state.folios.filter((f) => f.orderId === order.id).map(folioValue);
  const pending = sum(pendingPurchases(order.id).map((p) => p.amount));
  const hasValue = folios.length > 0 || pending > 0;
  return {
    investedAmount: hasValue ? round2(sum(folios.map((f) => f.redeemableInvested)) + pending) : null,
    currentValue: hasValue ? round2(sum(folios.map((f) => f.redeemableCurrent)) + pending) : null,
    pendingInvestmentAmount: pending,
    refundPendingAmount: 0,
    withdrawableAmount: round2(sum(folios.map((f) => f.redeemableCurrent))),
  };
}

function hasAllotment(order: Order): boolean {
  return Boolean(order.firstAllotmentAt) || state.folios.some((f) => f.orderId === order.id && f.invested > 0);
}

export function orderState(order: Order): string | null {
  switch (order.status) {
    case 'order_failed':
      return order.systematic ? 'under_review' : 'needs_you';
    case 'order_cancelled':
      return 'stopped';
    case 'awaiting_kyc_approval':
      return 'getting_invested';
    case 'order_placed':
      return hasAllotment(order) ? 'active' : 'getting_invested';
    default:
      return 'needs_you';
  }
}

export function firstAllotmentOf(order: Order): string | null {
  return order.firstAllotmentAt ?? pendingPurchases(order.id)[0]?.expectedAllotmentAt ?? null;
}

export function orderStartDate(order: Order): string | null {
  if (order.systematic) return order.startDate ?? istDay(new Date(order.createdAt));
  return order.activatedAt ? istDay(new Date(order.activatedAt)) : null;
}

function nextInstallment(order: Order): string | null {
  return order.systematic && order.status === 'order_placed' ? order.nextInstallmentDate : null;
}

export function orderListRow(order: Order) {
  const fund = fundById(order.fundId);
  const values = orderValues(order);
  return {
    id: order.id,
    fundId: order.fundId,
    isin: fund?.isin ?? null,
    fundName: fund?.name ?? null,
    status: order.status,
    sipAmount: order.amount,
    frequency: order.frequency,
    systematic: order.systematic,
    goal: order.goal,
    goalTargetDate: order.goalTargetDate,
    goalTargetAmount: order.goalTargetAmount,
    rating: order.rating,
    investedAmount: values.investedAmount,
    currentValue: values.currentValue,
    pendingInvestmentAmount: values.pendingInvestmentAmount,
    refundPendingAmount: values.refundPendingAmount,
    withdrawableAmount: values.withdrawableAmount,
    orderState: orderState(order),
    createdAt: order.createdAt,
    startDate: orderStartDate(order),
    activatedAt: order.activatedAt,
    nextInstallmentDate: nextInstallment(order),
    cancellation: order.status === 'order_cancelled' ? order.cancellation : null,
    firstAllotmentAt: firstAllotmentOf(order),
  };
}

function otherHoldings() {
  const folios = state.folios.filter((f) => f.orderId === null).map(folioValue);
  if (!folios.length) return null;
  const currentValue = round2(sum(folios.map((f) => f.redeemableCurrent)));
  return {
    investedAmount: round2(sum(folios.map((f) => f.redeemableInvested))),
    currentValue,
    withdrawableAmount: currentValue,
  };
}

export function orderList() {
  const rows = liveOrders()
    .filter((o) => {
      if (o.status !== 'order_cancelled') return true;
      return orderValues(o).investedAmount !== null || state.purchases.some((p) => p.orderId === o.id);
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(orderListRow);
  const other = otherHoldings();
  return {
    data: rows,
    total: rows.length,
    other,
    totalWithdrawableAmount: round2(sum(rows.map((r) => r.withdrawableAmount)) + (other?.withdrawableAmount ?? 0)),
  };
}

export function orderDetails(order: Order) {
  const fund = fundById(order.fundId);
  const values = orderValues(order);
  const firstAllotmentAt = firstAllotmentOf(order);
  return {
    sipId: order.id,
    fundId: order.fundId,
    fundName: fund?.name ?? null,
    startDate: orderStartDate(order),
    activatedAt: order.activatedAt,
    amount: order.amount,
    frequency: order.frequency,
    systematic: order.systematic,
    nextInstallmentDate: nextInstallment(order),
    unitsAllocationDate: order.systematic ? null : firstAllotmentAt,
    status: order.status,
    bankId: order.bankId,
    goal: order.goal,
    goalTargetDate: order.goalTargetDate,
    goalTargetAmount: order.goalTargetAmount,
    rating: order.rating,
    ratingComment: order.ratingComment,
    ratedAt: order.ratedAt,
    investedAmount: values.investedAmount,
    currentValue: values.currentValue,
    pendingInvestmentAmount: values.pendingInvestmentAmount,
    refundPendingAmount: values.refundPendingAmount,
    cancellation: order.status === 'order_cancelled' ? order.cancellation : null,
    firstAllotmentAt,
    orderState: orderState(order),
    pendingInvestments: pendingPurchases(order.id).map(pendingRow),
    refundPendingPayments: [],
  };
}

function previousWorkingDay(day: string): string {
  let current = addDays(day, -1);
  while (!isBusinessDay(current)) current = addDays(current, -1);
  return current;
}

function withdrawalStrip(w: Withdrawal) {
  const phase = withdrawalPhase(w);
  const open = phase === 'queued' || phase === 'placed' || phase === 'processing';
  const endedAt = open ? null : w.parts.map((p) => p.endedAt ?? w.createdAt).sort().at(-1) ?? null;
  return {
    id: w.id,
    amount: round2(sum(w.parts.map((p) => p.amount))),
    phase,
    isLate: open && istDay() > w.usuallyPaidOutBy,
    investmentOrderId: w.orderId,
    tradeDate: w.tradeDate,
    usuallyPaidOutBy: w.usuallyPaidOutBy,
    latestBy: w.latestBy,
    endedAt,
  };
}

export function recentWithdrawals() {
  const since = previousWorkingDay(istDay());
  return state.withdrawals
    .filter((w) => w.status === 'verified')
    .map(withdrawalStrip)
    .filter((w) => w.endedAt === null || istDay(new Date(w.endedAt)) >= since)
    .reverse();
}

export function portfolioSummary() {
  const folios = state.folios.map(folioValue);
  const pendingRows = pendingPurchases().map(pendingRow);
  const pending = sum(pendingRows.map((p) => p.amount));
  const invested = sum(folios.map((f) => f.redeemableInvested));
  const current = sum(folios.map((f) => f.redeemableCurrent));
  const gain = round2(current - invested);
  return {
    totalInvestedAmount: round2(invested + pending),
    currentMarketValue: round2(current + pending),
    returnsAndLoss: gain,
    returnsAndLossPercentage: invested > 0 ? round2((gain / invested) * 100) : 0,
    cagr: invested > 0 ? 9.87 : 0,
    xirr: invested > 0 ? 12.41 : 0,
    pendingInvestmentAmount: pending,
    earliestExpectedAllotmentAt: pendingRows[0]?.expectedAllotmentAt ?? null,
    pendingInvestments: pendingRows,
    refundPendingAmount: 0,
    refundPendingPayments: [],
    withdrawals: recentWithdrawals(),
  };
}

export function holdingsReport() {
  const pending = sum(pendingPurchases().map((p) => p.amount));
  const byIsin = new Map<string, { isin: string; schemeName: string; investedAmount: number; currentMarketValue: number; asOn: string }>();
  for (const folio of state.folios) {
    const fund = fundById(folio.fundId);
    if (!fund) continue;
    const value = folioValue(folio);
    const row = byIsin.get(fund.isin) ?? {
      isin: fund.isin,
      schemeName: fund.schemeName,
      investedAmount: 0,
      currentMarketValue: 0,
      asOn: fund.navDate,
    };
    row.investedAmount = round2(row.investedAmount + value.invested);
    row.currentMarketValue = round2(row.currentMarketValue + value.current);
    byIsin.set(fund.isin, row);
  }
  const holdings = [...byIsin.values()];
  return {
    holdings,
    totalInvestedAmount: round2(sum(holdings.map((h) => h.investedAmount)) + pending),
    totalCurrentMarketValue: round2(sum(holdings.map((h) => h.currentMarketValue)) + pending),
    pendingInvestmentAmount: pending,
  };
}

export function withdrawableFolios() {
  return {
    folios: state.folios
      .map((f) => ({
        folioNumber: f.folioNumber,
        investmentOrderId: f.orderId,
        withdrawableAmount: round2(folioValue(f).redeemableCurrent),
      }))
      .filter((f) => f.withdrawableAmount > 0)
      .sort((a, b) => b.withdrawableAmount - a.withdrawableAmount),
  };
}
