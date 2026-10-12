import { addDays, addMonths, allotmentFromDay, allotmentFromInstant, iso, istDay } from './dates.ts';
import { addToFolio } from './money.ts';
import {
  delayMs,
  findOrder,
  liveOrders,
  navOf,
  nextHexId,
  nextId,
  state,
  type BankAccount,
  type Mandate,
  type Order,
  type Payment,
  type Purchase,
  type RpdTxn,
} from './store.ts';
import { fullName } from './user.ts';

const ELSS_FUND = 'FND10000003';
const PRE_CONSENT = new Set(['amount_selected', 'bank_linked', 'mandate_pending', 'consent_pending']);
const OPEN_MANDATE = new Set(['CREATED', 'SUBMITTED']);
const RPD_ACCOUNT = { accountNumber: '50100987654321', ifscCode: 'HDFC0001234', bankName: 'HDFC Bank' };
const PAYMENT_FAILURE = 'We couldn’t collect the money — your bank didn’t complete the payment';

export function scheduleBankVerification(bank: BankAccount): void {
  bank.status = 'PENDING';
  bank.remarks = 'Pre-verification submitted for WEALTH_BANK_VERIFICATION';
  bank.updatedAt = iso();
  bank.resolveAt = Date.now() + delayMs();
}

function resolveBank(bank: BankAccount): void {
  const outcome = state.outcomes.bankVerification;
  bank.updatedAt = iso();
  bank.resolveAt = null;
  if (outcome === 'verified') {
    bank.status = 'VERIFIED';
    bank.remarks = 'Bank account verified via pre-verification';
    return;
  }
  if (outcome === 'pending') {
    bank.remarks = 'Pre-verification timed out — awaiting FP completion';
    return;
  }
  bank.status = 'FAILED';
  bank.remarks =
    outcome === 'name_mismatch'
      ? 'name_match_low_confidence'
      : outcome === 'attempts_exceeded'
        ? 'verification attempts exceeded'
        : 'account_closed';
}

function saveFetchedBank(txn: RpdTxn): void {
  const existing = state.banks.find((b) => b.accountNumber === RPD_ACCOUNT.accountNumber && b.ifscCode === RPD_ACCOUNT.ifscCode);
  if (existing) {
    txn.bankAccountId = existing.id;
    return;
  }
  const payerName =
    state.outcomes.bankVerification === 'name_mismatch' ? 'SAMPLE TRADERS' : (fullName(state.user) ?? 'SAMPLE USER').toUpperCase();
  const bank: BankAccount = {
    id: nextId('BNK_DET'),
    ...RPD_ACCOUNT,
    branchName: 'MOCK BRANCH',
    accountType: 'savings',
    accountHolderName: payerName,
    status: 'NOT_INITIATED',
    remarks: null,
    nameAtBank: payerName,
    updatedAt: null,
    createdAt: iso(),
    resolveAt: null,
  };
  scheduleBankVerification(bank);
  state.banks.unshift(bank);
  txn.bankAccountId = bank.id;
}

function advanceKyc(now: number): void {
  const kyc = state.kyc;
  if (kyc.stage === 'under_review' && now >= kyc.stageAt + delayMs()) {
    kyc.stage = kyc.hasSignature ? 'digilocker' : 'signature';
    kyc.stageAt = now;
    return;
  }
  if (kyc.stage !== 'digilocker' && kyc.stage !== 'esign') return;
  const outcome = state.outcomes.kyc;
  if (outcome === 'pending' || now < kyc.stageAt + delayMs()) return;
  kyc.stageAt = now;
  if (outcome === 'failed') kyc.stage = 'failed';
  else if (kyc.stage === 'digilocker') kyc.stage = 'esign';
  else kyc.stage = outcome === 'approved' ? 'verified' : 'submitted';
  if (kyc.stage === 'verified') releaseHeldOrders();
}

function lumpsumPurchase(orderId: string): Purchase | undefined {
  return state.purchases.find((p) => p.orderId === orderId && p.kind === 'lumpsum');
}

export function addLumpsumPurchase(order: Order, at: string): Purchase {
  const purchase: Purchase = {
    id: nextHexId('mfp_'),
    orderId: order.id,
    amount: order.amount,
    kind: 'lumpsum',
    scheduledOn: null,
    createdAt: at,
    debitedAt: null,
    state: 'scheduled',
    expectedAllotmentAt: null,
    units: null,
    nav: null,
    investedAt: null,
    failureReason: null,
  };
  state.purchases.push(purchase);
  return purchase;
}

function placeOrder(order: Order, now: number): void {
  if (state.kyc.stage !== 'verified') {
    order.placeAt = null;
    order.status = 'awaiting_kyc_approval';
    return;
  }
  const outcome = state.outcomes.placement;
  if (outcome === 'pending') {
    order.placeAt = now + delayMs();
    return;
  }
  order.placeAt = null;
  if (outcome === 'failed') {
    order.status = 'order_failed';
    return;
  }
  if (!order.systematic) {
    order.status = 'payment_pending';
    addLumpsumPurchase(order, iso(new Date(now)));
    createPayment(order, now);
    return;
  }
  order.status = 'order_placed';
  order.activatedAt = iso(new Date(now));
  if (order.frequency === 'daily') order.startDate = addDays(istDay(new Date(now)), 1);
  order.nextInstallmentDate = order.startDate;
}

export function createPayment(order: Order, now = Date.now()): Payment {
  const payment: Payment = { id: nextId('FP_PT'), orderId: order.id, status: 'PENDING', checkoutUrl: null, createdAt: now };
  state.payments.push(payment);
  const purchase = lumpsumPurchase(order.id);
  if (purchase?.state === 'failed') {
    purchase.state = 'scheduled';
    purchase.failureReason = null;
  }
  return payment;
}

function advanceOrders(now: number): void {
  for (const order of liveOrders()) {
    if (order.status === 'consent_verified' && order.placeAt !== null && now >= order.placeAt) placeOrder(order, now);
  }
}

function advanceBanksAndRpd(now: number): void {
  for (const bank of state.banks) {
    if (bank.status === 'PENDING' && bank.resolveAt !== null && now >= bank.resolveAt) resolveBank(bank);
  }
  for (const txn of state.rpd) {
    if (txn.status === 'SUCCESS' && !txn.bankAccountId && txn.rowAt !== null && now >= txn.rowAt) saveFetchedBank(txn);
    if (txn.status === 'CREATED' && now > Date.parse(txn.expiresAt)) txn.status = 'EXPIRED';
  }
}

export function advance(now = Date.now()): void {
  advanceKyc(now);
  advanceBanksAndRpd(now);
  advanceOrders(now);
}

export function releaseHeldOrders(): void {
  for (const order of liveOrders()) {
    if (order.status === 'awaiting_kyc_approval') {
      order.status = 'consent_verified';
      order.placeAt = Date.now() + delayMs();
    }
  }
}

export function applyPaymentOutcome(payment: Payment, outcome: string): void {
  if (outcome === 'pending') payment.status = 'INITIATED';
  if (outcome === 'success') settlePayment(payment);
  if (outcome === 'failed') {
    payment.status = 'FAILED';
    const purchase = lumpsumPurchase(payment.orderId);
    if (purchase?.state === 'scheduled') {
      purchase.state = 'failed';
      purchase.failureReason = PAYMENT_FAILURE;
    }
  }
}

export function settlePayment(payment: Payment): void {
  payment.status = 'SUCCESS';
  const order = findOrder(payment.orderId);
  if (!order || order.status !== 'payment_pending') return;
  const at = iso();
  order.status = 'order_placed';
  order.activatedAt = at;
  const purchase = lumpsumPurchase(order.id) ?? addLumpsumPurchase(order, at);
  purchase.state = 'paid';
  purchase.failureReason = null;
  purchase.debitedAt = at;
  purchase.expectedAllotmentAt = allotmentFromInstant(at);
}

export function applyMandateOutcome(mandate: Mandate, outcome: string): void {
  const order = findOrder(mandate.orderId);
  if (outcome === 'pending') mandate.status = 'SUBMITTED';
  if (outcome === 'approved') {
    mandate.status = 'APPROVED';
    if (order?.status === 'mandate_pending') order.status = 'consent_pending';
  }
  if (outcome === 'rejected' || outcome === 'cancelled') {
    mandate.status = outcome === 'rejected' ? 'REJECTED' : 'CANCELLED';
    mandate.failureReason = outcome === 'rejected' ? 'Mandate rejected by the customer at the bank' : null;
    if (order && PRE_CONSENT.has(order.status)) order.deleted = true;
  }
}

export function settleOpenMandates(outcome: 'approved' | 'rejected'): number {
  const open = state.mandates.filter((m) => OPEN_MANDATE.has(m.status));
  for (const mandate of open) applyMandateOutcome(mandate, outcome);
  return open.length;
}

export function applyRpdOutcome(txn: RpdTxn, outcome: string): void {
  if (outcome === 'success') {
    txn.status = 'SUCCESS';
    txn.rowAt = Date.now() + delayMs();
  }
  if (outcome === 'failure') txn.status = 'FAILURE';
  if (outcome === 'expired') txn.status = 'EXPIRED';
}

export function approveKyc(): void {
  state.kyc.stage = 'verified';
  state.kyc.stageAt = Date.now();
  releaseHeldOrders();
}

export function collectSipInstallments(success: boolean): number {
  const today = istDay();
  const at = iso();
  const sips = liveOrders().filter((o) => o.systematic && o.status === 'order_placed');
  for (const order of sips) {
    state.purchases.push({
      id: nextHexId('mfp_'),
      orderId: order.id,
      amount: order.amount,
      kind: 'sip',
      scheduledOn: today,
      createdAt: at,
      debitedAt: success ? at : null,
      state: success ? 'paid' : 'failed',
      expectedAllotmentAt: success ? allotmentFromDay(today) : null,
      units: null,
      nav: null,
      investedAt: null,
      failureReason: success ? null : 'Not enough balance in your bank',
    });
    const base = order.nextInstallmentDate && order.nextInstallmentDate > today ? order.nextInstallmentDate : today;
    order.nextInstallmentDate = order.frequency === 'daily' ? addDays(today, 1) : addMonths(base, 1);
  }
  return sips.length;
}

export function allotPendingPurchases(): number {
  const at = iso();
  const live = new Set(liveOrders().map((o) => o.id));
  const pending = state.purchases.filter((p) => p.state === 'paid' && live.has(p.orderId));
  for (const purchase of pending) {
    const order = findOrder(purchase.orderId);
    if (!order) continue;
    const nav = navOf(order.fundId);
    const units = Number((purchase.amount / nav).toFixed(3));
    purchase.state = 'invested';
    purchase.units = units;
    purchase.nav = nav;
    purchase.investedAt = at;
    let folio = state.folios.find((f) => f.orderId === order.id);
    if (!folio) {
      folio = { folioNumber: `${nextId('FOLIO').slice(5)}/01`, orderId: order.id, fundId: order.fundId, units: 0, invested: 0, lockedUnits: 0 };
      state.folios.push(folio);
    }
    addToFolio(folio, units, purchase.amount);
    if (order.fundId === ELSS_FUND) folio.lockedUnits = Number((folio.lockedUnits + units).toFixed(3));
    order.firstAllotmentAt ??= at;
  }
  return pending.length;
}

export function settleInitiatedPayments(): number {
  const initiated = state.payments.filter((p) => p.status === 'INITIATED' || p.status === 'APPROVED');
  initiated.forEach(settlePayment);
  return initiated.length;
}

export function moveWithdrawals(phase: 'processing' | 'paid_out' | 'not_accepted'): number {
  const at = iso();
  let moved = 0;
  for (const w of state.withdrawals.filter((x) => x.status === 'verified')) {
    for (const part of w.parts) {
      if (part.phase !== 'placed' && part.phase !== 'processing') continue;
      moved += 1;
      part.submittedAt ??= at;
      part.phase = phase;
      if (phase === 'processing') continue;
      part.endedAt = at;
      const folio = state.folios.find((f) => f.folioNumber === part.folioNumber);
      if (phase === 'not_accepted' && folio) addToFolio(folio, part.units, part.cost);
    }
  }
  return moved;
}

export function moveMarket(percent: number): void {
  for (const fundId of Object.keys(state.navs)) {
    state.navs[fundId] = Number((state.navs[fundId] * (1 + percent / 100)).toFixed(4));
  }
}

export function startPlacement(order: Order): void {
  order.status = 'consent_verified';
  order.consentVerified = true;
  order.placeAt = Date.now() + delayMs();
}
