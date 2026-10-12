import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { addDays, istDay } from '../src/state/dates.ts';
import { PNG_SIGNATURE, startMock, type Mock } from './helpers.ts';

const ORDERS = '/api/v1/wealth/investment-order';
let mock: Mock;

afterEach(() => mock?.close());

async function completeFlow(url: string) {
  const res = await fetch(`${url}/complete`, { method: 'POST' });
  return res.json();
}

async function assertPortfolioConsistent() {
  const summary = (await mock.call('GET', '/api/v1/wealth/portfolio/summary')).body;
  const orders = (await mock.call('GET', ORDERS)).body;
  const tx = (await mock.call('GET', '/api/v1/wealth/transactions?page=1&pageSize=100')).body;
  const holdings = (await mock.call('GET', '/api/v1/wealth/holdings')).body;
  const rowsValue = orders.data.reduce((t: number, o: { currentValue: number | null }) => t + (o.currentValue ?? 0), 0);
  assert.equal(Math.round((rowsValue + (orders.other?.currentValue ?? 0)) * 100), Math.round(summary.currentMarketValue * 100));
  const pendingSum = summary.pendingInvestments.reduce((t: number, p: { amount: number }) => t + p.amount, 0);
  assert.equal(pendingSum, summary.pendingInvestmentAmount);
  assert.equal(holdings.pendingInvestmentAmount, summary.pendingInvestmentAmount);
  const received = tx.data.filter((r: { status: string }) => r.status === 'payment_received').map((r: { id: string }) => r.id).sort();
  assert.deepEqual(received, summary.pendingInvestments.map((p: { purchaseId: string }) => p.purchaseId).sort());
  return { summary, orders, tx, holdings };
}

async function verifiedBank(): Promise<string> {
  const bank = await mock.call('POST', '/api/v1/users/USR10000001/bank-accounts', {
    accountNumber: '998877665544',
    ifscCode: 'ICIC0001234',
    bankName: 'ICICI Bank',
    accountHolderName: 'Riya Sharma',
    accountType: 'SAVINGS',
  });
  assert.equal(bank.status, 201);
  const status = await mock.call('GET', `/api/v1/users/bank-accounts/${bank.body.id}/verification-status`);
  assert.equal(status.body.status, 'VERIFIED');
  return bank.body.id;
}

async function consent(orderId: string) {
  const otp = await mock.call('POST', `${ORDERS}/${orderId}/consent/otp-trigger`, { investmentOrderId: orderId });
  assert.equal(otp.status, 200);
  assert.equal(otp.body.success, true);
  const wrong = await mock.call('POST', `${ORDERS}/${orderId}/consent/verify`, {
    investmentOrderId: orderId,
    requestId: otp.body.requestId,
    otpCode: '654321',
  });
  assert.deepEqual(wrong.body, { error: 'INVALID_OTP', message: 'Invalid OTP' });
  const ok = await mock.call('POST', `${ORDERS}/${orderId}/consent/verify`, {
    investmentOrderId: orderId,
    requestId: otp.body.requestId,
    otpCode: '123456',
  });
  assert.deepEqual(ok.body, { success: true });
}

describe('first monthly SIP with KYC, mandate and held order', () => {
  it('moves through every stage with consistent follow-up reads', async () => {
    mock = await startMock('pan-verified-needs-kyc');
    const startDate = addDays(istDay(), 5);
    const created = await mock.call('POST', ORDERS, { fundId: 'FND10000001', amount: 1000, systematic: true, frequency: 'monthly', startDate });
    assert.equal(created.status, 200);
    const id = created.body.investmentOrderId;
    assert.match(id, /^INV_ORD\d{8}$/);
    assert.equal(created.body.amount, 1000);

    const bankId = await verifiedBank();
    const linked = await mock.call('POST', ORDERS, { investmentOrderId: id, fundId: 'FND10000001', bankId });
    assert.equal(linked.body.amount, '1000.00');
    assert.equal((await mock.call('GET', `${ORDERS}/${id}`)).body.status, 'bank_linked');

    assert.equal((await mock.call('GET', `${ORDERS}/${id}/mandate/status`)).status, 404);
    const mandate = await mock.call('GET', `${ORDERS}/${id}/mandate/url`);
    assert.equal(mandate.status, 200);
    assert.equal((await mock.call('GET', `${ORDERS}/${id}`)).body.status, 'mandate_pending');
    assert.equal((await completeFlow(mandate.body.url)).outcome, 'approved');
    assert.deepEqual((await mock.call('GET', `${ORDERS}/${id}/mandate/status`)).body, { status: 'APPROVED', failureReason: null });
    assert.equal((await mock.call('GET', `${ORDERS}/${id}`)).body.status, 'consent_pending');

    const pre = await mock.call('POST', '/api/v1/wealth/pre-verification', {});
    assert.equal(pre.body.panVerified, true);
    const before = await mock.call('GET', '/api/v1/wealth/additional-details/evaluation');
    assert.equal(before.body.complete, false);
    assert.ok(before.body.missingFields.includes('income_slab'));
    await mock.call('POST', '/api/v1/users/USR10000001', {
      gender: 'female',
      maritalStatus: 'Single',
      occupationType: 'private_sector',
      sourceOfWealth: 'salary',
      incomeSlab: 'Rs. 5 Lakhs to Rs. 10 Lakhs',
      annualIncome: 'Rs. 5 Lakhs to Rs. 10 Lakhs',
      pepDetails: 'not_applicable',
    });
    await mock.call('POST', '/api/v1/users/USR10000001', { fatherName: 'Anil Sharma', aadhaarLastFour: '1234', addressLine1: '12 Sample Street', pincode: '560001' });
    assert.deepEqual((await mock.call('GET', '/api/v1/wealth/additional-details/evaluation')).body, { complete: true, missingFields: [] });

    assert.deepEqual((await mock.call('GET', '/api/v1/wealth/kyc/evaluation')).body, { kycNeeded: true });
    const init = await mock.call('POST', '/api/v1/wealth/kyc/initiation');
    assert.equal(init.body.nextStep, 'SIGNATURE_UPLOAD');
    assert.deepEqual((await mock.call('POST', '/api/v1/wealth/kyc/signature', { signatureBase64: PNG_SIGNATURE })).body, {
      message: 'Signature uploaded successfully',
    });
    const steps: string[] = [];
    for (let i = 0; i < 5; i++) {
      const status = (await mock.call('GET', '/api/v1/wealth/kyc/status')).body;
      steps.push(status.alreadyDone ? 'DONE' : status.nextStep);
      if (status.alreadyDone) {
        assert.equal(status.kycVerified, false);
        assert.deepEqual(status.completedSteps, ['SIGNATURE_UPLOAD', 'DIGILOCKER_REDIRECT', 'ESIGN_REDIRECT']);
        break;
      }
      assert.match(status.redirectUrl, /^http:\/\//);
    }
    assert.ok(steps.includes('ESIGN_REDIRECT'));
    assert.equal(steps.at(-1), 'DONE');
    assert.deepEqual((await mock.call('GET', '/api/v1/wealth/kyc/evaluation')).body, { kycNeeded: false });

    await consent(id);
    const held = (await mock.call('GET', `${ORDERS}/${id}`)).body;
    assert.equal(held.status, 'awaiting_kyc_approval');
    assert.equal(held.orderState, 'getting_invested');

    await mock.control('events', { id: 'approve_kyc' });
    const placed = (await mock.call('GET', `${ORDERS}/${id}`)).body;
    assert.equal(placed.status, 'order_placed');
    assert.equal(placed.nextInstallmentDate, startDate);
    assert.equal(placed.investedAmount, null);
    let snapshot = await assertPortfolioConsistent();
    assert.equal(snapshot.summary.totalInvestedAmount, 0);

    await mock.control('events', { id: 'collect_sip' });
    snapshot = await assertPortfolioConsistent();
    assert.equal(snapshot.summary.pendingInvestmentAmount, 1000);
    assert.equal(snapshot.orders.data[0].orderState, 'getting_invested');

    await mock.control('events', { id: 'allot_units' });
    snapshot = await assertPortfolioConsistent();
    assert.equal(snapshot.summary.pendingInvestmentAmount, 0);
    assert.equal(snapshot.summary.totalInvestedAmount, 1000);
    assert.equal(snapshot.orders.data[0].orderState, 'active');
    assert.equal(snapshot.holdings.holdings.length, 1);
    const invested = snapshot.tx.data[0];
    assert.equal(invested.status, 'invested');
    const detail = (await mock.call('GET', `/api/v1/wealth/transactions/${invested.id}`)).body;
    assert.equal(detail.status, 'invested');
    assert.equal(detail.timeline.length, 3);
  });
});

describe('lumpsum payment', () => {
  async function lumpsumAwaitingPayment() {
    mock = await startMock('ready-to-invest');
    const bankId = (await mock.call('GET', '/api/v1/users/USR10000001/bank-accounts')).body[0].id;
    const created = await mock.call('POST', ORDERS, { fundId: 'FND10000002', amount: 5000, systematic: false });
    assert.equal(created.body.frequency, null);
    const id = created.body.investmentOrderId;
    await mock.call('POST', ORDERS, { investmentOrderId: id, fundId: 'FND10000002', bankId });
    await consent(id);
    assert.equal((await mock.call('GET', `${ORDERS}/${id}`)).body.status, 'payment_pending');
    assert.deepEqual((await mock.call('GET', `${ORDERS}/${id}/payment-status`)).body, { status: 'PENDING' });
    return id;
  }

  it('success places the order and puts money in transit', async () => {
    const id = await lumpsumAwaitingPayment();
    const link = await mock.call('GET', `${ORDERS}/${id}/payment-url`);
    assert.match(link.body.checkoutUrl, /\/__mock\/flow\/FLOW\d+$/);
    const result = await completeFlow(link.body.checkoutUrl);
    assert.equal(result.returnUrl, `blinkmoney://wealth/sip/payment-status?investmentOrderId=${id}`);
    assert.deepEqual((await mock.call('GET', `${ORDERS}/${id}/payment-status`)).body, { status: 'SUCCESS' });
    const order = (await mock.call('GET', `${ORDERS}/${id}`)).body;
    assert.equal(order.status, 'order_placed');
    assert.equal(order.pendingInvestments[0].orderKind, 'lumpsum');
    assert.equal(order.unitsAllocationDate, order.firstAllotmentAt);
    await assertPortfolioConsistent();
  });

  it('failure keeps the order payable with a new link', async () => {
    const id = await lumpsumAwaitingPayment();
    await mock.control('outcomes', { key: 'payment', value: 'failed' });
    const first = await mock.call('GET', `${ORDERS}/${id}/payment-url`);
    await completeFlow(first.body.checkoutUrl);
    assert.deepEqual((await mock.call('GET', `${ORDERS}/${id}/payment-status`)).body, { status: 'FAILED' });
    assert.equal((await mock.call('GET', `${ORDERS}/${id}`)).body.status, 'payment_pending');
    const retry = await mock.call('GET', `${ORDERS}/${id}/payment-url`);
    assert.notEqual(retry.body.checkoutUrl, first.body.checkoutUrl);
  });

  it('a pending bank payment blocks new links until the bank confirms', async () => {
    const id = await lumpsumAwaitingPayment();
    await mock.control('outcomes', { key: 'payment', value: 'pending' });
    await completeFlow((await mock.call('GET', `${ORDERS}/${id}/payment-url`)).body.checkoutUrl);
    assert.deepEqual((await mock.call('GET', `${ORDERS}/${id}/payment-status`)).body, { status: 'INITIATED' });
    const blocked = await mock.call('GET', `${ORDERS}/${id}/payment-url`);
    assert.equal(blocked.status, 400);
    assert.equal(blocked.body.message, 'A payment is already in progress for this investment order');
    await mock.control('events', { id: 'settle_payments' });
    assert.equal((await mock.call('GET', `${ORDERS}/${id}`)).body.status, 'order_placed');
  });
});

describe('mandate rejection', () => {
  it('soft-deletes a pre-consent order like core-server', async () => {
    mock = await startMock('setup-in-progress');
    const sip = (await mock.call('GET', ORDERS)).body.data.find((o: { systematic: boolean }) => o.systematic);
    await mock.control('outcomes', { key: 'mandate', value: 'rejected' });
    await completeFlow((await mock.call('GET', `${ORDERS}/${sip.id}/mandate/url`)).body.url);
    assert.equal((await mock.call('GET', `${ORDERS}/${sip.id}/mandate/status`)).body.status, 'REJECTED');
    const gone = await mock.call('GET', `${ORDERS}/${sip.id}`);
    assert.equal(gone.status, 404);
    assert.equal(gone.body.message, 'Investment order not found for user');
  });
});

describe('withdrawal', () => {
  it('places, verifies and pays out with consistent balances', async () => {
    mock = await startMock('active-investor');
    const folios = (await mock.call('GET', '/api/v1/wealth/folios')).body.folios;
    const folio = folios.find((f: { investmentOrderId: string | null }) => f.investmentOrderId === 'INV_ORD10000001');
    const preview = (await mock.call('GET', '/api/v1/wealth/withdrawals/preview?investmentOrderId=INV_ORD10000001')).body;
    assert.deepEqual(preview.payoutBank, { bankName: 'HDFC Bank', accountLast4: '4321', isVerified: true });
    assert.match(preview.tradeDate, /^\d{4}-\d{2}-\d{2}$/);
    const tooMuch = await mock.call('POST', '/api/v1/wealth/withdrawals', {
      investmentOrderId: 'INV_ORD10000001',
      folios: [{ folioNumber: folio.folioNumber, amount: folio.withdrawableAmount + 1 }],
    });
    assert.equal(tooMuch.status, 400);
    assert.match(tooMuch.body.message, /^Folio 91234567\/01 has ₹[\d,.]+ to withdraw$/);
    const placed = await mock.call('POST', '/api/v1/wealth/withdrawals', {
      investmentOrderId: 'INV_ORD10000001',
      folios: [{ folioNumber: folio.folioNumber, amount: 1000 }],
    });
    assert.equal(placed.status, 200);
    assert.match(placed.body.withdrawalId, /^WDR\d{8}$/);
    assert.equal((await mock.call('GET', `/api/v1/wealth/transactions/${placed.body.withdrawalId}`)).status, 404);
    const verify = (otpCode: string) =>
      mock.call('POST', `/api/v1/wealth/withdrawals/${placed.body.withdrawalId}/verify`, { requestId: placed.body.requestId, otpCode });
    assert.equal((await verify('999999')).body.error, 'INVALID_OTP');
    const detail = (await verify('123456')).body;
    assert.equal(detail.status, 'submitted');
    assert.ok(['placed', 'queued'].includes(detail.phase));
    assert.equal(detail.parts.length, 1);
    assert.equal((await verify('123456')).status, 409);
    const after = (await mock.call('GET', '/api/v1/wealth/folios')).body.folios.find(
      (f: { folioNumber: string }) => f.folioNumber === folio.folioNumber,
    );
    assert.ok(Math.abs(folio.withdrawableAmount - after.withdrawableAmount - 1000) < 0.05);
    const { summary, tx } = await assertPortfolioConsistent();
    assert.equal(summary.withdrawals[0].id, placed.body.withdrawalId);
    assert.equal(tx.data.find((r: { id: string }) => r.id === placed.body.withdrawalId).statusLabel, 'Processing');
    await mock.control('events', { id: 'withdrawals_paid' });
    const paid = (await mock.call('GET', `/api/v1/wealth/transactions/${placed.body.withdrawalId}`)).body;
    assert.equal(paid.phase, 'paid_out');
    assert.equal(paid.headline, 'Paid out to your bank');
  });
});

describe('bank fetch via UPI', () => {
  it('shows the saving state before the fetched account appears', async () => {
    mock = await startMock('ready-to-invest');
    await mock.control('delay', { seconds: 1 });
    const start = await mock.call('POST', '/api/v1/bank/verification/initiate');
    assert.equal(start.body.status, 'CREATED');
    assert.deepEqual((await mock.call('GET', '/api/v1/bank/verification/status')).body, {
      transactionId: start.body.transactionId,
      status: 'CREATED',
      bankAccount: null,
    });
    await completeFlow(start.body.verificationLink);
    const saving = (await mock.call('GET', '/api/v1/bank/verification/status')).body;
    assert.equal(saving.status, 'SUCCESS');
    assert.equal(saving.bankAccount.bankAccountId, null);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const saved = (await mock.call('GET', '/api/v1/bank/verification/status')).body;
    assert.match(saved.bankAccount.bankAccountId, /^BNK_DET\d{8}$/);
    const banks = (await mock.call('GET', '/api/v1/users/USR10000001/bank-accounts')).body;
    assert.equal(banks[0].accountType, 'savings');
  });
});

describe('QA controls', () => {
  it('auth failure affects authenticated calls only', async () => {
    mock = await startMock('ready-to-invest');
    await mock.control('auth-failure', { mode: 'session_expired' });
    const res = await mock.call('GET', '/api/v1/users/USR10000001');
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, { message: 'Session expired or invalidated', error: 'Unauthorized', statusCode: 401 });
    const publicRes = await fetch(`${mock.base}/api/v1/faqs?set=help_center`);
    assert.equal(publicRes.status, 200);
  });

  it('one-shot overrides hit only the next matching request', async () => {
    mock = await startMock('ready-to-invest');
    await mock.control('faults', { method: 'GET', path: '/api/v1/wealth/funds', mode: 'status', status: 503 });
    assert.equal((await mock.call('GET', '/api/v1/wealth/funds')).status, 503);
    assert.equal((await mock.call('GET', '/api/v1/wealth/funds')).status, 200);
    await mock.control('faults', { method: 'GET', path: '/api/v1/wealth/holdings', mode: 'network' });
    await assert.rejects(() => mock.call('GET', '/api/v1/wealth/holdings'));
  });

  it('a scenario reset restores the same starting data and ids', async () => {
    mock = await startMock('active-investor');
    const run = async () => {
      const created = await mock.call('POST', ORDERS, { fundId: 'FND10000001', amount: 500, systematic: true, frequency: 'daily' });
      const otp = await mock.call('POST', '/api/v1/auth/otp/request', { channel: 'mobile', identifier: '+919000000001' });
      const summary = (await mock.call('GET', '/api/v1/wealth/portfolio/summary')).body;
      return { id: created.body.investmentOrderId, requestId: otp.body.requestId, value: summary.currentMarketValue };
    };
    const first = await run();
    await mock.control('scenario', { id: 'active-investor' });
    await mock.control('delay', { seconds: 0 });
    assert.deepEqual(await run(), first);
  });
});

describe('regressions found in review', () => {
  it('accepts 2-decimal withdrawal amounts that are not exact in floating point', async () => {
    mock = await startMock('active-investor');
    const other = (await mock.call('GET', '/api/v1/wealth/folios')).body.folios.find((f: { investmentOrderId: string | null }) => !f.investmentOrderId);
    const res = await mock.call('POST', '/api/v1/wealth/withdrawals', {
      investmentOrderId: null,
      folios: [{ folioNumber: other.folioNumber, amount: other.withdrawableAmount }],
    });
    assert.equal(res.status, 200);
  });

  it('a pending placement recovers once the outcome changes', async () => {
    mock = await startMock('ready-to-invest');
    await mock.control('outcomes', { key: 'placement', value: 'pending' });
    const bankId = (await mock.call('GET', '/api/v1/users/USR10000001/bank-accounts')).body[0].id;
    const id = (await mock.call('POST', ORDERS, { fundId: 'FND10000002', amount: 1000, systematic: false })).body.investmentOrderId;
    await mock.call('POST', ORDERS, { investmentOrderId: id, fundId: 'FND10000002', bankId });
    await consent(id);
    assert.equal((await mock.call('GET', `${ORDERS}/${id}`)).body.status, 'consent_verified');
    await mock.control('outcomes', { key: 'placement', value: 'placed' });
    assert.equal((await mock.call('GET', `${ORDERS}/${id}`)).body.status, 'payment_pending');
    const row = (await mock.call('GET', '/api/v1/wealth/transactions')).body.data[0];
    assert.equal(row.status, 'scheduled');
    assert.equal(row.description, 'Complete your payment to invest.');
    await mock.control('outcomes', { key: 'payment', value: 'failed' });
    await completeFlow((await mock.call('GET', `${ORDERS}/${id}/payment-url`)).body.checkoutUrl);
    assert.equal((await mock.call('GET', '/api/v1/wealth/transactions')).body.data[0].status, 'failed');
    await mock.call('GET', `${ORDERS}/${id}/payment-url`);
    assert.equal((await mock.call('GET', '/api/v1/wealth/transactions')).body.data[0].status, 'scheduled');
  });

  it('collecting an installment moves a future monthly date forward one month', async () => {
    mock = await startMock('active-investor');
    const before = (await mock.call('GET', `${ORDERS}/INV_ORD10000001`)).body.nextInstallmentDate;
    await mock.control('events', { id: 'collect_sip' });
    const after = (await mock.call('GET', `${ORDERS}/INV_ORD10000001`)).body.nextInstallmentDate;
    assert.notEqual(after, before);
    assert.ok(after > before);
  });

  it('mandate links are reused and a waiting mandate can be settled', async () => {
    mock = await startMock('setup-in-progress');
    const sip = (await mock.call('GET', ORDERS)).body.data.find((o: { systematic: boolean }) => o.systematic);
    const first = (await mock.call('GET', `${ORDERS}/${sip.id}/mandate/url`)).body.url;
    assert.equal((await mock.call('GET', `${ORDERS}/${sip.id}/mandate/url`)).body.url, first);
    await mock.control('events', { id: 'mandates_approve' });
    assert.equal((await mock.call('GET', `${ORDERS}/${sip.id}`)).body.status, 'consent_pending');
  });

  it('auth failure leaves public routes alone even with a bearer token', async () => {
    mock = await startMock('ready-to-invest');
    await mock.control('auth-failure', { mode: 'unauthorized' });
    assert.equal((await mock.call('POST', '/api/v1/auth/otp/request', { channel: 'email', identifier: 'qa@example.com' })).status, 200);
    assert.equal((await mock.call('GET', '/api/v1/wealth/funds')).status, 401);
  });

  it('seeded withdrawals use business-day payout dates and past timestamps', async () => {
    mock = await startMock('withdrawal-in-progress');
    const now = Date.now();
    for (const w of (await mock.call('GET', '/api/v1/wealth/portfolio/summary')).body.withdrawals) {
      const detail = (await mock.call('GET', `/api/v1/wealth/transactions/${w.id}`)).body;
      assert.ok(detail.usuallyPaidOutBy > detail.tradeDate);
      for (const step of detail.timeline) if (step.at) assert.ok(Date.parse(step.at) <= now);
    }
  });
});
