import { Router, type Request, type Response } from 'express';
import { FUNDS, fundById, fundByIsin, type AmountLimit, type Fund } from '../fixtures/funds.ts';
import { bodyOf, fail, invalid } from '../mock/http.ts';
import { advance, createPayment, startPlacement } from '../state/advance.ts';
import { addMonths, displayDay, istDay } from '../state/dates.ts';
import { checkOtp, isRateLimited, issueOtp, isUuid, OTP_ERRORS } from '../state/otp.ts';
import { orderDetails, orderList } from '../state/portfolio.ts';
import { findOrder, navOf, nextId, state, type Order } from '../state/store.ts';
import { createFlow } from './flows.ts';
import { sendBankNotVerified } from './onboarding.ts';

export const invest = Router();

const BASE = '/api/v1/wealth/investment-order';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DISCARDABLE = new Set(['amount_selected', 'bank_linked', 'mandate_pending', 'consent_pending', 'consent_verified']);
const LIVE_MANDATE = new Set(['CREATED', 'SUBMITTED', 'APPROVED']);
const PAYMENT_LINK_TTL = 15 * 60 * 1000;

const CANCEL_CODES = [
  'amount_not_available',
  'start_new_sip',
  'investment_or_withdrawal_delay',
  'app_or_trust_issue',
  'custom_reason',
  'investment_returns_not_as_expected',
  'exit_load_not_as_expected',
  'switch_to_other_scheme',
  'fund_manager_changed',
  'investment_goal_complete',
  'mandate_not_ready',
  'invest_later',
  'customer_support_not_satisfactory',
  'amc_support_not_satisfactory',
];

const CANCELLATION_REASONS = {
  reasons: [
    { code: 'amount_not_available', label: 'I need money for other things', requiresCustomReason: false },
    { code: 'start_new_sip', label: 'I want to start a new SIP', requiresCustomReason: false },
    { code: 'investment_or_withdrawal_delay', label: 'It takes too long to invest or withdraw my money', requiresCustomReason: false },
    { code: 'app_or_trust_issue', label: 'App issue or trust issue', requiresCustomReason: false },
    { code: 'custom_reason', label: 'Other', allowsCustomReason: true, requiresCustomReason: false },
  ],
  customReasonMaxLength: 255,
};

function orderParam(req: Request): string {
  return String(req.params.id);
}

function notFoundForUser(res: Response, id: string): void {
  fail(res, 404, `Investment order with id ${id} not found for user ${state.user.id}`);
}

function fundJson(fund: Fund) {
  return {
    fundId: fund.fundId,
    schemeName: fund.schemeName,
    fundName: fund.fundName,
    alias: fund.alias,
    isin: fund.isin,
    planType: 'Direct',
    isActive: true,
    investmentLimits: fund.investmentLimits,
    allocation: fund.allocation,
  };
}

function navRow(label: string, value: string, rows: unknown): { label: string; value: string }[] {
  const list = Array.isArray(rows) ? (rows as { label: string; value: string }[]) : [];
  return [...list.filter((r) => r.label !== label), { label, value }];
}

invest.get('/api/v1/wealth/funds', (req, res) => {
  const forceSync = req.query.forceSync;
  if (forceSync !== undefined && forceSync !== 'true' && forceSync !== 'false') {
    return fail(res, 400, 'Validation failed (boolean string is expected)');
  }
  const isin = req.query.isin;
  if (typeof isin === 'string' && isin) {
    const fund = fundByIsin(isin);
    if (!fund) return fail(res, 400, `Fund with ISIN ${isin} is not a configured fund`);
    return res.json([fundJson(fund)]);
  }
  res.json(FUNDS.map(fundJson));
});

invest.get('/api/v1/wealth/funds/:isin/details', (req, res) => {
  const fund = fundByIsin(String(req.params.isin));
  if (!fund?.details) {
    res.status(404).json({ error: 'FUND_NOT_FOUND' });
    return;
  }
  const nav = navOf(fund.fundId);
  const navText = `₹${nav.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  res.json({
    isin: fund.isin,
    alias: fund.alias,
    ...fund.details,
    stats: navRow('NAV', navText, fund.details.stats),
    details: navRow('NAV as on', displayDay(fund.navDate), fund.details.details),
    nav,
    navDate: fund.navDate,
  });
});

function validateUpsert(b: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  if (typeof b.fundId !== 'string' || !b.fundId) errors.fundId = 'fundId should not be empty, fundId must be a string';
  if (b.amount !== undefined && typeof b.amount !== 'number') {
    errors.amount = 'amount must be a number conforming to the specified constraints';
  }
  if (b.frequency !== undefined && b.frequency !== 'monthly' && b.frequency !== 'daily') {
    errors.frequency = 'frequency must be one of the following values: monthly, daily';
  }
  if (b.startDate !== undefined && !DATE_RE.test(String(b.startDate))) errors.startDate = 'startDate must be in YYYY-MM-DD format';
  if (b.goalTargetDate !== undefined && !DATE_RE.test(String(b.goalTargetDate))) {
    errors.goalTargetDate = 'goalTargetDate must be in YYYY-MM-DD format';
  }
  const target = b.goalTargetAmount;
  if (target !== undefined && (typeof target !== 'number' || !Number.isInteger(target) || target < 1 || target > 1e12)) {
    errors.goalTargetAmount = 'goalTargetAmount must be an integer number';
  }
  return errors;
}

function isRealDate(day: string): boolean {
  return new Date(`${day}T00:00:00.000Z`).toISOString().slice(0, 10) === day;
}

function dateError(field: string, day: unknown): string | null {
  if (typeof day !== 'string') return null;
  if (!isRealDate(day)) return `${field} must be a valid calendar date`;
  if (day < istDay()) return `${field} must be today or a future date`;
  return null;
}

function slotFor(fund: Fund, systematic: boolean, frequency: string | null): AmountLimit | undefined {
  const limits = fund.investmentLimits;
  if (!systematic) return limits.lumpsum;
  return frequency === 'daily' || frequency === 'monthly' ? limits.sip?.[frequency] : undefined;
}

function amountError(fund: Fund, systematic: boolean, frequency: string | null, amount: number): string | null {
  const slot = slotFor(fund, systematic, frequency);
  const kind = systematic ? `${frequency} SIP` : 'lumpsum';
  if (!slot) return `This fund does not support ${kind} orders`;
  if (amount < slot.minAmount) return `amount must be at least ${slot.minAmount} for this fund`;
  if (slot.maxAmount > 0 && amount > slot.maxAmount) return `amount must not exceed ${slot.maxAmount} for this fund`;
  return null;
}

function upsertResponse(order: Order, amountTouched: boolean) {
  return {
    investmentOrderId: order.id,
    amount: amountTouched ? order.amount : order.amount.toFixed(2),
    frequency: order.frequency,
    systematic: order.systematic,
    startDate: order.startDate,
    bankId: order.bankId,
    goal: order.goal,
    goalTargetDate: order.goalTargetDate,
    goalTargetAmount: order.goalTargetAmount,
    resumedFromInvestmentOrderId: null,
  };
}

function createOrder(res: Response, b: Record<string, unknown>): void {
  const fund = fundById(String(b.fundId));
  if (!fund) return fail(res, 400, `Fund ${b.fundId} is not active or does not exist`);
  if (typeof b.amount !== 'number') return fail(res, 400, 'amount is required to create a investment order');
  const systematic = b.systematic !== false;
  const frequency = (b.frequency as 'monthly' | 'daily' | undefined) ?? null;
  if (!systematic && (frequency || b.startDate)) return fail(res, 400, 'frequency and startDate are not applicable to a lumpsum investment order');
  if (systematic && !frequency) return fail(res, 400, 'frequency is required to create a systematic investment order');
  if (frequency === 'monthly' && !b.startDate) return fail(res, 400, 'startDate is required for monthly SIP orders');
  if (frequency === 'daily' && b.startDate) return fail(res, 400, 'startDate must not be provided for daily SIP orders');
  const dateProblem = dateError('startDate', b.startDate) ?? dateError('goalTargetDate', b.goalTargetDate);
  if (dateProblem) return fail(res, 400, dateProblem);
  const amountProblem = amountError(fund, systematic, frequency, b.amount);
  if (amountProblem) return fail(res, 400, amountProblem);
  const order: Order = {
    id: nextId('INV_ORD'),
    fundId: fund.fundId,
    amount: b.amount,
    frequency,
    systematic,
    startDate: (b.startDate as string | undefined) ?? null,
    bankId: null,
    goal: typeof b.goal === 'string' ? b.goal : null,
    goalTargetDate: (b.goalTargetDate as string | undefined) ?? addMonths(istDay(), 60),
    goalTargetAmount: (b.goalTargetAmount as number | undefined) ?? 1000000,
    status: 'amount_selected',
    consentVerified: false,
    createdAt: new Date().toISOString(),
    activatedAt: null,
    nextInstallmentDate: null,
    firstAllotmentAt: null,
    cancellation: null,
    rating: null,
    ratingComment: null,
    ratedAt: null,
    deleted: false,
    placeAt: null,
  };
  state.orders.push(order);
  res.json(upsertResponse(order, true));
}

function linkBank(res: Response, order: Order, bankId: string): boolean {
  if (order.bankId === bankId) return true;
  const bank = state.banks.find((b) => b.id === bankId);
  if (!bank) {
    fail(res, 400, 'Bank account not found for this user');
    return false;
  }
  if (bank.status !== 'VERIFIED') {
    sendBankNotVerified(res, bank);
    return false;
  }
  if (state.mandates.some((m) => m.orderId === order.id && LIVE_MANDATE.has(m.status))) {
    fail(res, 400, 'Bank account cannot be changed after mandate creation');
    return false;
  }
  order.bankId = bankId;
  if (order.status === 'amount_selected') order.status = 'bank_linked';
  return true;
}

function updateOrder(res: Response, b: Record<string, unknown>): void {
  const id = String(b.investmentOrderId);
  const order = findOrder(id);
  if (!order) return notFoundForUser(res, id);
  const amountTouched = typeof b.amount === 'number' && b.amount !== order.amount;
  if (amountTouched) {
    const fund = fundById(order.fundId);
    const problem = fund ? amountError(fund, order.systematic, order.frequency, b.amount as number) : null;
    if (problem) return fail(res, 400, problem);
  }
  const dateProblem = dateError('startDate', b.startDate) ?? dateError('goalTargetDate', b.goalTargetDate);
  if (dateProblem) return fail(res, 400, dateProblem);
  if (typeof b.bankId === 'string' && !linkBank(res, order, b.bankId)) return;
  if (amountTouched) order.amount = b.amount as number;
  if (b.frequency === 'daily' || b.frequency === 'monthly') {
    order.frequency = b.frequency;
    if (b.frequency === 'daily' && order.status !== 'order_placed') order.startDate = null;
  }
  if (typeof b.startDate === 'string') order.startDate = b.startDate;
  if (typeof b.goal === 'string') order.goal = b.goal;
  if (typeof b.goalTargetDate === 'string') order.goalTargetDate = b.goalTargetDate;
  if (typeof b.goalTargetAmount === 'number') order.goalTargetAmount = b.goalTargetAmount;
  res.json(upsertResponse(order, amountTouched));
}

invest.post(BASE, (req, res) => {
  const b = bodyOf(req);
  const errors = validateUpsert(b);
  if (Object.keys(errors).length) return invalid(res, errors);
  if (b.bankId !== undefined && !b.investmentOrderId) {
    return fail(res, 400, 'bankId can only be linked to an existing investment order; create the order first, then update with bankId');
  }
  if (typeof b.investmentOrderId === 'string' && b.investmentOrderId) return updateOrder(res, b);
  createOrder(res, b);
});

invest.get(BASE, (_req, res) => {
  res.json(orderList());
});

invest.get(`${BASE}/cancellation-reasons`, (_req, res) => {
  res.json(CANCELLATION_REASONS);
});

invest.get(`${BASE}/:id`, (req, res) => {
  const order = findOrder(orderParam(req));
  if (!order) return fail(res, 404, 'Investment order not found for user');
  res.json(orderDetails(order));
});

function sanitize(text: unknown, max: number): string | undefined {
  if (typeof text !== 'string') return undefined;
  const clean = text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return clean || undefined;
}

invest.post(`${BASE}/:id/cancel`, (req, res) => {
  const b = bodyOf(req);
  if (b.cancellationCode !== undefined && !CANCEL_CODES.includes(String(b.cancellationCode))) {
    return invalid(res, { cancellationCode: `cancellationCode must be one of the following values: ${CANCEL_CODES.join(', ')}` });
  }
  const customReason = sanitize(b.customReason, 255);
  if (customReason && !/[A-Za-z0-9]/.test(customReason)) {
    return invalid(res, { customReason: 'customReason must contain at least one letter or number' });
  }
  const order = findOrder(orderParam(req));
  if (!order) return fail(res, 404, 'Investment order not found for user');
  if (!order.systematic) return fail(res, 400, 'A lumpsum investment order cannot be cancelled');
  if (order.status !== 'order_placed') return fail(res, 400, `Investment order cannot be cancelled in status: ${order.status}`);
  let code = (b.cancellationCode as string | undefined) ?? (customReason ? 'custom_reason' : 'invest_later');
  if (code === 'custom_reason' && !customReason) code = 'invest_later';
  order.status = 'order_cancelled';
  order.cancellation = { source: 'user', at: new Date().toISOString(), code };
  order.nextInstallmentDate = null;
  res.json({ success: true, message: 'Investment order cancelled successfully' });
});

invest.post(`${BASE}/:id/discard`, (req, res) => {
  const order = findOrder(orderParam(req));
  if (!order) return fail(res, 404, 'Investment order not found');
  const allowed = DISCARDABLE.has(order.status) || (order.status === 'order_failed' && !order.systematic);
  if (!allowed) return fail(res, 400, 'Only pending orders can be discarded');
  order.deleted = true;
  res.json({ success: true, message: 'Investment order discarded' });
});

invest.post(`${BASE}/:id/rating`, (req, res) => {
  const b = bodyOf(req);
  const rating = b.rating;
  if (typeof rating !== 'number' || !Number.isInteger(rating)) return invalid(res, { rating: 'rating must be an integer number' });
  if (rating < 1) return invalid(res, { rating: 'rating must not be less than 1' });
  if (rating > 5) return invalid(res, { rating: 'rating must not be greater than 5' });
  const order = findOrder(orderParam(req));
  if (!order) return fail(res, 404, 'Investment order not found for user');
  if (order.rating !== null) return fail(res, 400, 'Investment order has already been rated');
  order.rating = rating;
  order.ratingComment = sanitize(b.comment, 500) ?? null;
  order.ratedAt = new Date().toISOString();
  res.json({ investmentOrderId: order.id, rating, ratingComment: order.ratingComment, ratedAt: order.ratedAt });
});

invest.post(`${BASE}/:id/consent/otp-trigger`, (req, res) => {
  const b = bodyOf(req);
  if (typeof b.investmentOrderId !== 'string' || !b.investmentOrderId) {
    return invalid(res, { investmentOrderId: 'investmentOrderId should not be empty' });
  }
  const id = orderParam(req);
  const order = findOrder(id);
  if (!order) return notFoundForUser(res, id);
  if (order.consentVerified) return fail(res, 400, 'Consent already verified');
  const allowed = order.systematic ? order.status === 'consent_pending' : ['bank_linked', 'consent_pending'].includes(order.status);
  if (!allowed) return fail(res, 400, 'Order is not awaiting consent');
  if (isRateLimited(state.user.mobile)) {
    res.status(400).json(OTP_ERRORS.rateLimited);
    return;
  }
  const otp = issueOtp('sip_consent', state.user.mobile, order.id);
  order.status = 'consent_pending';
  res.json({ success: true, requestId: otp.requestId });
});

invest.post(`${BASE}/:id/consent/verify`, (req, res) => {
  const b = bodyOf(req);
  const errors: Record<string, string> = {};
  if (!isUuid(b.requestId)) errors.requestId = 'requestId must be a UUID';
  if (typeof b.otpCode !== 'string' || !b.otpCode) errors.otpCode = 'otpCode should not be empty';
  if (typeof b.investmentOrderId !== 'string' || !b.investmentOrderId) errors.investmentOrderId = 'investmentOrderId should not be empty';
  if (Object.keys(errors).length) return invalid(res, errors);
  const id = orderParam(req);
  const order = findOrder(id);
  if (!order) return notFoundForUser(res, id);
  if (order.consentVerified) return fail(res, 400, 'Consent already verified');
  const error = checkOtp(b.requestId as string, b.otpCode as string, (o) => o.purpose === 'sip_consent' && o.refId === order.id);
  if (error) {
    res.status(400).json(error);
    return;
  }
  startPlacement(order);
  res.json({ success: true });
});

function latestPayment(orderId: string) {
  return state.payments.filter((p) => p.orderId === orderId).at(-1);
}

invest.get(`${BASE}/:id/payment-url`, (req, res) => {
  const order = findOrder(orderParam(req));
  if (!order) return fail(res, 404, 'Investment order not found');
  if (order.systematic) {
    return order.frequency === 'monthly'
      ? fail(res, 400, 'Url can not be generated for monthly sip')
      : fail(res, 404, 'Payment redirect url can not be generated');
  }
  if (order.status === 'consent_verified' && order.placeAt !== null) {
    order.placeAt = Date.now();
    advance();
  }
  if (order.status !== 'payment_pending') return fail(res, 400, `Investment order cannot be processed in status: ${order.status}`);
  if (!order.bankId) return fail(res, 400, 'Bank not attached to the investment order id');
  let payment = latestPayment(order.id);
  if (payment && ['INITIATED', 'APPROVED', 'SUCCESS'].includes(payment.status)) {
    return fail(res, 400, 'A payment is already in progress for this investment order');
  }
  const reusable = payment && ['CREATED', 'PENDING'].includes(payment.status) && Date.now() - payment.createdAt < PAYMENT_LINK_TTL;
  if (!payment || !reusable) payment = createPayment(order);
  payment.checkoutUrl ??= createFlow(req, 'payment', payment.id, order.id);
  res.json({ checkoutUrl: payment.checkoutUrl });
});

invest.get(`${BASE}/:id/payment-status`, (req, res) => {
  const order = findOrder(orderParam(req));
  if (!order) return fail(res, 404, 'Investment order not found');
  const payment = latestPayment(order.id);
  if (!payment) return fail(res, 404, 'No Payment exist');
  res.json({ status: payment.status });
});

invest.get(`${BASE}/:id/mandate/url`, (req, res) => {
  const id = orderParam(req);
  const order = findOrder(id);
  if (!order) return notFoundForUser(res, id);
  if (!order.systematic) return fail(res, 400, 'Mandate is not required for a lumpsum investment order');
  if (!order.bankId) return fail(res, 404, 'Bank id not found for this investment order');
  const bank = state.banks.find((b) => b.id === order.bankId);
  if (!bank) return fail(res, 400, 'Bank account not found for this user');
  if (bank.status !== 'VERIFIED') return sendBankNotVerified(res, bank);
  if (!state.user.hasInvestmentAccount) return fail(res, 404, `Investor profile not found for userId: ${state.user.id}`);
  let mandate = state.mandates.filter((m) => m.orderId === order.id).at(-1);
  if (mandate?.status === 'APPROVED') return fail(res, 409, 'Mandate already approved for this investment order');
  if (!mandate || mandate.status === 'REJECTED' || mandate.status === 'CANCELLED') {
    mandate = { id: nextId('FP_MND'), orderId: order.id, status: 'CREATED', failureReason: null, createdAt: new Date().toISOString(), url: null };
    state.mandates.push(mandate);
  }
  order.status = 'mandate_pending';
  mandate.url ??= createFlow(req, 'mandate', mandate.id, order.id);
  res.json({ url: mandate.url });
});

invest.get(`${BASE}/:id/mandate/status`, (req, res) => {
  const mandate = state.mandates.filter((m) => m.orderId === orderParam(req)).at(-1);
  if (!mandate) return fail(res, 404, 'mandate not found');
  res.json({ status: mandate.status, failureReason: mandate.failureReason });
});
