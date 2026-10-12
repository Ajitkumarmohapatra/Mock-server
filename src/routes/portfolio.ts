import { Router } from 'express';
import { bodyOf, fail, invalid } from '../mock/http.ts';
import { istDay, withdrawalDates } from '../state/dates.ts';
import { hasAtMostTwoDecimals, round2, rupees, takeFromFolio } from '../state/money.ts';
import { checkOtp, isRateLimited, issueOtp, isUuid, OTP_ERRORS } from '../state/otp.ts';
import { folioValue, holdingsReport, portfolioSummary, withdrawableFolios } from '../state/portfolio.ts';
import { findOrder, navOf, nextId, state, type Withdrawal } from '../state/store.ts';
import { purchaseDetail, transactionPage, withdrawalDetail } from '../state/transactions.ts';

export const portfolio = Router();

const BASE = '/api/v1/wealth';

portfolio.get(`${BASE}/portfolio/summary`, (_req, res) => {
  res.json(portfolioSummary());
});

portfolio.get(`${BASE}/holdings`, (_req, res) => {
  res.json(holdingsReport());
});

portfolio.get(`${BASE}/transactions`, (req, res) => {
  const month = req.query.month;
  if (month !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month))) return fail(res, 400, 'month must be in YYYY-MM format');
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const pageSize = req.query.pageSize === undefined ? (month ? 100 : 20) : Number(req.query.pageSize);
  const errors: Record<string, string> = {};
  if (!Number.isInteger(page) || page < 1) errors.page = 'page must not be less than 1';
  if (!Number.isInteger(pageSize) || pageSize < 1) errors.pageSize = 'pageSize must not be less than 1';
  if (pageSize > 100) errors.pageSize = 'pageSize must not be greater than 100';
  if (Object.keys(errors).length) return invalid(res, errors);
  res.json(transactionPage(page, pageSize, month as string | undefined));
});

portfolio.get(`${BASE}/transactions/:transactionId`, (req, res) => {
  const id = String(req.params.transactionId);
  if (id.startsWith('mfp_')) {
    if (!state.user.hasInvestmentAccount) return fail(res, 404, 'Investment account not found for user');
    const purchase = state.purchases.find((p) => p.id === id && findOrder(p.orderId));
    if (!purchase) return fail(res, 404, `Transaction not found: ${id}`);
    return res.json(purchaseDetail(purchase));
  }
  const withdrawal = state.withdrawals.find((w) => w.id === id && w.status === 'verified');
  if (!withdrawal) return fail(res, 404, `Transaction not found: ${id}`);
  res.json(withdrawalDetail(withdrawal));
});

portfolio.get(`${BASE}/folios`, (_req, res) => {
  res.json(withdrawableFolios());
});

portfolio.get(`${BASE}/withdrawals/preview`, (req, res) => {
  const id = req.query.investmentOrderId;
  const order = typeof id === 'string' ? findOrder(id) : undefined;
  const bank = state.banks.find((b) => b.id === order?.bankId);
  const dates = withdrawalDates();
  res.json({
    payoutBank: bank ? { bankName: bank.bankName, accountLast4: bank.accountNumber.slice(-4), isVerified: bank.status === 'VERIFIED' } : null,
    tradeDate: dates.tradeDate,
    tradesToday: dates.tradeDate === istDay(),
    usuallyPaidOutBy: dates.usuallyPaidOutBy,
    latestBy: dates.latestBy,
  });
});

function validatePlacement(b: Record<string, unknown>) {
  if (b.investmentOrderId !== undefined && b.investmentOrderId !== null && typeof b.investmentOrderId !== 'string') {
    return { investmentOrderId: 'investmentOrderId must be a string' };
  }
  if (!Array.isArray(b.folios)) return { folios: 'folios must be an array' };
  if (!b.folios.length) return { folios: 'folios must contain at least 1 elements' };
  const items: Record<string, Record<string, string>> = {};
  b.folios.forEach((raw, index) => {
    const f = (raw ?? {}) as Record<string, unknown>;
    const errors: Record<string, string> = {};
    if (typeof f.folioNumber !== 'string' || !f.folioNumber) errors.folioNumber = 'folioNumber should not be empty';
    if (typeof f.amount !== 'number' || f.amount <= 0 || !hasAtMostTwoDecimals(f.amount)) {
      errors.amount = 'amount must be a positive number';
    }
    if (Object.keys(errors).length) items[String(index)] = errors;
  });
  return Object.keys(items).length ? { folios: items } : null;
}

portfolio.post(`${BASE}/withdrawals`, (req, res) => {
  const b = bodyOf(req);
  const errors = validatePlacement(b);
  if (errors) {
    res.status(422).json({ status: 422, errors });
    return;
  }
  const orderId = (b.investmentOrderId as string | null | undefined) ?? null;
  if (orderId && !findOrder(orderId)) return fail(res, 404, `Investment order not found: ${orderId}`);
  const requested = b.folios as { folioNumber: string; amount: number }[];
  if (new Set(requested.map((f) => f.folioNumber)).size !== requested.length) return fail(res, 400, 'A folio can appear only once in a withdrawal');
  if (!state.user.hasInvestmentAccount) return fail(res, 404, `Investment account old ID not found for user: ${state.user.id}`);
  const folios = [];
  for (const item of requested) {
    const folio = state.folios.find((f) => f.folioNumber === item.folioNumber && f.orderId === orderId);
    if (!folio) return fail(res, 400, `Folio ${item.folioNumber} can't be withdrawn from this investment`);
    const available = round2(folioValue(folio).redeemableCurrent);
    if (Math.round(item.amount * 100) > Math.round(available * 100)) {
      return fail(res, 400, `Folio ${item.folioNumber} has ${rupees(available)} to withdraw`);
    }
    folios.push({ folio, amount: item.amount });
  }
  if (new Set(folios.map((f) => f.folio.fundId)).size > 1) return fail(res, 400, 'A withdrawal can only come from one fund');
  if (isRateLimited(state.user.mobile)) {
    res.status(400).json(OTP_ERRORS.rateLimited);
    return;
  }
  const withdrawal: Withdrawal = {
    id: nextId('WDR'),
    orderId,
    fundId: folios[0].folio.fundId,
    status: 'created',
    createdAt: new Date().toISOString(),
    ...withdrawalDates(),
    parts: folios.map(({ folio, amount }) => ({
      folioNumber: folio.folioNumber,
      amount,
      phase: 'placed',
      units: 0,
      nav: navOf(folio.fundId),
      cost: 0,
      submittedAt: null,
      endedAt: null,
    })),
  };
  state.withdrawals.push(withdrawal);
  const otp = issueOtp('redemption', state.user.mobile, withdrawal.id);
  res.json({ withdrawalId: withdrawal.id, requestId: otp.requestId });
});

function findWithdrawal(id: string) {
  return state.withdrawals.find((w) => w.id === id);
}

portfolio.post(`${BASE}/withdrawals/:withdrawalId/otp`, (req, res) => {
  const withdrawal = findWithdrawal(String(req.params.withdrawalId));
  if (!withdrawal) return fail(res, 404, `Withdrawal not found: ${req.params.withdrawalId}`);
  if (withdrawal.status === 'verified') return fail(res, 409, 'This withdrawal is already placed');
  if (isRateLimited(state.user.mobile)) {
    res.status(400).json(OTP_ERRORS.rateLimited);
    return;
  }
  res.json({ requestId: issueOtp('redemption', state.user.mobile, withdrawal.id).requestId });
});

function placeParts(withdrawal: Withdrawal): void {
  for (const part of withdrawal.parts) {
    const folio = state.folios.find((f) => f.folioNumber === part.folioNumber);
    if (!folio) continue;
    const taken = takeFromFolio(folio, part.amount, part.nav);
    part.units = taken.units;
    part.cost = taken.cost;
  }
}

portfolio.post(`${BASE}/withdrawals/:withdrawalId/verify`, (req, res) => {
  const b = bodyOf(req);
  const errors: Record<string, string> = {};
  if (!isUuid(b.requestId)) errors.requestId = 'requestId must be a UUID';
  if (typeof b.otpCode !== 'string' || !b.otpCode) errors.otpCode = 'otpCode should not be empty';
  if (Object.keys(errors).length) return invalid(res, errors);
  const withdrawal = findWithdrawal(String(req.params.withdrawalId));
  if (!withdrawal) return fail(res, 404, `Withdrawal not found: ${req.params.withdrawalId}`);
  if (withdrawal.status === 'verified') return fail(res, 409, 'This withdrawal is already placed');
  if (!state.user.email) return fail(res, 400, 'Email and mobile are required on your profile to place a withdrawal');
  const otp = state.otps.find((o) => o.requestId === b.requestId);
  if (!otp || otp.purpose !== 'redemption') return fail(res, 400, 'This OTP was not sent for a withdrawal');
  const error = checkOtp(b.requestId as string, b.otpCode as string, (o) => o.purpose === 'redemption');
  if (error) {
    res.status(400).json(error);
    return;
  }
  withdrawal.status = 'verified';
  placeParts(withdrawal);
  res.json(withdrawalDetail(withdrawal));
});
