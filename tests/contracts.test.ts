import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { encrypt, startMock, type Mock } from './helpers.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const USER_KEYS = [
  'id', 'firstName', 'middleName', 'lastName', 'email', 'status', 'portfolioHoldingsStatus', 'portfolioHoldingsLastFetchedAt',
  'mobile', 'panNumber', 'isPanVerified', 'isMobileVerified', 'isEmailVerified', 'dateOfBirth', 'gender', 'city', 'state',
  'pincode', 'houseNo', 'addressLine1', 'district', 'areaLocality', 'landmark', 'regularKycStatus', 'vcipKycStatus',
  'regularKycVerifiedAt', 'vcipKycVerifiedAt', 'fatherName', 'spouseName', 'motherName', 'maritalStatus', 'qualification',
  'incomeSlab', 'residenceType', 'occupation', 'natureOfBusiness', 'occupationType', 'sourceOfWealth', 'pepDetails',
  'residentialStatus', 'referralCode', 'referredBy', 'lender',
];

describe('framework behaviour shared by every core-server route', () => {
  let mock: Mock;
  before(async () => (mock = await startMock()));
  after(() => mock.close());

  it('rejects methods other than GET and POST with the HttpMethodsMiddleware body', async () => {
    const res = await mock.call('PUT', '/api/v1/users/USR1');
    assert.equal(res.status, 405);
    assert.deepEqual(res.body, {
      statusCode: 405,
      error: 'Method Not Allowed',
      message: 'HTTP method PUT is not allowed. Only GET and POST are permitted.',
    });
  });

  it('answers unknown routes with the Nest 404 shape and never forwards them', async () => {
    const res = await mock.call('GET', '/api/v1/does-not-exist?x=1');
    assert.equal(res.status, 404);
    assert.equal(res.body.message, 'Cannot GET /api/v1/does-not-exist?x=1');
    assert.equal(res.body.error, 'Not Found');
    assert.equal(res.body.statusCode, 404);
    assert.match(res.body.mock, /not forwarded/);
  });

  it('decrypts the app RSA+AES request envelope', async () => {
    const res = await mock.call('POST', '/api/v1/auth/otp/request', encrypt({ channel: 'mobile', identifier: '+919000000001' }));
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('rejects an envelope it cannot decrypt like RsaCryptoMiddleware', async () => {
    const res = await mock.call('POST', '/api/v1/auth/otp/request', { encryptedKey: 'AAAA', iv: 'AAAA', encrypted: 'AAAA' });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, { message: 'Invalid hybrid encrypted request body' });
  });
});

describe('auth and users contracts', () => {
  let mock: Mock;
  before(async () => (mock = await startMock()));
  after(() => mock.close());

  it('OTP request returns 200 with a UUID request id', async () => {
    const res = await mock.call('POST', '/api/v1/auth/otp/request', { channel: 'mobile', identifier: '+919000000001' });
    assert.equal(res.status, 200);
    assert.match(res.body.requestId, UUID);
    assert.deepEqual(Object.keys(res.body), ['requestId', 'success', 'error']);
    assert.equal(res.body.error, null);
  });

  it('OTP request business failures are HTTP 200 with success false', async () => {
    const res = await mock.call('POST', '/api/v1/auth/otp/request', { channel: 'mobile', identifier: '+911111111111' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { requestId: null, success: false, error: 'Unprocessable Entity Exception' });
  });

  it('OTP request validation failures use the 422 status/errors shape', async () => {
    const res = await mock.call('POST', '/api/v1/auth/otp/request', { channel: 'sms', identifier: 'x' });
    assert.equal(res.status, 422);
    assert.deepEqual(res.body, { status: 422, errors: { channel: 'channel must be one of the following values: email, mobile' } });
  });

  it('wrong, expired and exhausted OTPs return flat error objects without statusCode', async () => {
    const { body } = await mock.call('POST', '/api/v1/auth/otp/request', { channel: 'mobile', identifier: '+919000000002' });
    const verify = (otpCode: string) =>
      mock.call('POST', '/api/v1/auth/otp/verify', {
        requestId: body.requestId,
        otpCode,
        identifier: '+919000000002',
        channel: 'mobile',
        generateAuth: true,
      });
    const wrong = await verify('111111');
    assert.equal(wrong.status, 400);
    assert.deepEqual(wrong.body, { error: 'INVALID_OTP', message: 'Invalid OTP' });
    const expired = await verify('000000');
    assert.deepEqual(expired.body, { error: 'OTP_EXPIRED', message: 'OTP has expired' });
    for (let i = 0; i < 4; i++) await verify('222222');
    const locked = await verify('123456');
    assert.deepEqual(locked.body, {
      error: 'OTP_MAX_ATTEMPTS_EXCEEDED',
      message: 'Maximum verification attempts exceeded. Please request a new OTP.',
    });
  });

  it('successful mobile OTP returns tokens and a masked login user', async () => {
    const { body } = await mock.call('POST', '/api/v1/auth/otp/request', { channel: 'mobile', identifier: '+919876543210' });
    const res = await mock.call('POST', '/api/v1/auth/otp/verify', {
      requestId: body.requestId,
      otpCode: '123456',
      identifier: '+919876543210',
      channel: 'mobile',
      generateAuth: true,
    });
    assert.equal(res.status, 200);
    assert.deepEqual(Object.keys(res.body), ['refreshToken', 'token', 'tokenExpires', 'user', 'loggedInAt']);
    assert.equal(typeof res.body.tokenExpires, 'number');
    assert.deepEqual(Object.keys(res.body.user), ['id', 'firstName', 'middleName', 'lastName', 'email', 'mobile', 'status', 'referralCode']);
    assert.equal(res.body.user.mobile, '98******10');
    assert.equal(res.body.user.status, 'initiated');
  });

  it('GET /users/:id returns the full user without timestamps and with masking', async () => {
    const res = await mock.call('GET', '/api/v1/users/anything');
    assert.equal(res.status, 200);
    assert.deepEqual(Object.keys(res.body), USER_KEYS);
    assert.equal('updatedAt' in res.body, false);
    assert.match(res.body.mobile, /^\d{2}\*{6}\d{2}$/);
  });

  it('profile update validation and the shadowed support-device route', async () => {
    const bad = await mock.call('POST', '/api/v1/users/USR1', { incomeSlab: 'lots' });
    assert.equal(bad.status, 422);
    assert.equal(bad.body.status, 422);
    assert.match(bad.body.errors.incomeSlab, /^incomeSlab must be one of the following values/);
    const devices = await mock.call('POST', '/api/v1/users/devices', { installId: 'x', platform: 'ios', screenWidth: 390 });
    assert.equal(devices.status, 200);
    assert.deepEqual(Object.keys(devices.body), USER_KEYS);
  });

  it('PAN verify, leads and bank account create return 201', async () => {
    await mock.control('scenario', { id: 'pan-verified-needs-kyc' });
    assert.equal((await mock.call('POST', '/api/v1/users/pan/verify', {})).status, 201);
    assert.equal((await mock.call('POST', '/api/v1/leads', { mobile: '9000000001' })).status, 201);
    const bank = await mock.call('POST', '/api/v1/users/USR1/bank-accounts', {
      accountNumber: '123456789012',
      ifscCode: 'HDFC0001234',
      bankName: 'HDFC Bank',
      accountHolderName: 'Riya Sharma',
      accountType: 'SAVINGS',
    });
    assert.equal(bank.status, 201);
    assert.equal(bank.body.accountNumber, '*******89012');
    assert.equal(bank.body.verification.status, 'PENDING');
  });

  it('public helpers keep their exact error bodies', async () => {
    assert.deepEqual((await mock.call('GET', '/api/v1/referrals/referrer?referral-code=')).body, { error: 'INVALID_REFERRAL_CODE' });
    const faq = await mock.call('GET', '/api/v1/faqs?set=unknown_set');
    assert.deepEqual(faq.body, { message: 'No active FAQs for set unknown_set', error: 'Bad Request', statusCode: 400 });
    const ifsc = await mock.call('GET', '/api/v1/lookup/ifsc?ifsc=ZZZZ0000001');
    assert.equal(ifsc.status, 404);
    assert.deepEqual(ifsc.body, { statusCode: 404, message: 'Unable to find IFSC details' });
  });
});

describe('wealth contracts for a new user', () => {
  let mock: Mock;
  before(async () => (mock = await startMock()));
  after(() => mock.close());

  it('empty portfolio summary has every key the app requires', async () => {
    const res = await mock.call('GET', '/api/v1/wealth/portfolio/summary');
    assert.deepEqual(res.body, {
      totalInvestedAmount: 0,
      currentMarketValue: 0,
      returnsAndLoss: 0,
      returnsAndLossPercentage: 0,
      cagr: 0,
      xirr: 0,
      pendingInvestmentAmount: 0,
      earliestExpectedAllotmentAt: null,
      pendingInvestments: [],
      refundPendingAmount: 0,
      refundPendingPayments: [],
      withdrawals: [],
    });
  });

  it('empty orders, holdings, folios and transactions', async () => {
    assert.deepEqual((await mock.call('GET', '/api/v1/wealth/investment-order')).body, {
      data: [],
      total: 0,
      other: null,
      totalWithdrawableAmount: 0,
    });
    assert.deepEqual((await mock.call('GET', '/api/v1/wealth/holdings')).body, {
      holdings: [],
      totalInvestedAmount: 0,
      totalCurrentMarketValue: 0,
      pendingInvestmentAmount: 0,
    });
    assert.deepEqual((await mock.call('GET', '/api/v1/wealth/folios')).body, { folios: [] });
    assert.deepEqual((await mock.call('GET', '/api/v1/wealth/transactions')).body, {
      data: [],
      total: 0,
      meta: { page: 1, pageSize: 20, totalPages: 0, hasMore: false, months: [] },
    });
  });

  it('transaction query validation mirrors the DTO', async () => {
    const month = await mock.call('GET', '/api/v1/wealth/transactions?month=2026-13');
    assert.deepEqual(month.body, { statusCode: 400, message: 'month must be in YYYY-MM format', error: 'Bad Request' });
    const size = await mock.call('GET', '/api/v1/wealth/transactions?pageSize=101');
    assert.deepEqual(size.body, { status: 422, errors: { pageSize: 'pageSize must not be greater than 100' } });
  });

  it('fund list and fund fact sheet', async () => {
    const funds = await mock.call('GET', '/api/v1/wealth/funds');
    assert.ok(Array.isArray(funds.body));
    assert.deepEqual(Object.keys(funds.body[0]), [
      'fundId', 'schemeName', 'fundName', 'alias', 'isin', 'planType', 'isActive', 'investmentLimits', 'allocation',
    ]);
    const missing = await mock.call('GET', '/api/v1/wealth/funds/INF000TEST02/details');
    assert.equal(missing.status, 404);
    assert.deepEqual(missing.body, { error: 'FUND_NOT_FOUND' });
    const sheet = await mock.call('GET', '/api/v1/wealth/funds/INF000TEST01/details');
    assert.equal(sheet.body.isin, 'INF000TEST01');
    assert.ok(sheet.body.summary.title && sheet.body.about);
    assert.match(sheet.body.navDate, /^\d{4}-\d{2}-\d{2}$/);
  });

  it('investment order validation messages', async () => {
    const lowAmount = await mock.call('POST', '/api/v1/wealth/investment-order', {
      fundId: 'FND10000001',
      amount: 50,
      systematic: true,
      frequency: 'daily',
    });
    assert.equal(lowAmount.status, 400);
    assert.deepEqual(lowAmount.body, { message: 'amount must be at least 100 for this fund', error: 'Bad Request', statusCode: 400 });
    const dailyWithDate = await mock.call('POST', '/api/v1/wealth/investment-order', {
      fundId: 'FND10000001',
      amount: 500,
      frequency: 'daily',
      startDate: '2099-01-01',
    });
    assert.equal(dailyWithDate.body.message, 'startDate must not be provided for daily SIP orders');
    const noDaily = await mock.call('POST', '/api/v1/wealth/investment-order', { fundId: 'FND10000002', amount: 500, frequency: 'daily' });
    assert.equal(noDaily.body.message, 'This fund does not support daily SIP orders');
    const bankFirst = await mock.call('POST', '/api/v1/wealth/investment-order', { fundId: 'FND10000001', bankId: 'BNK_DET1' });
    assert.equal(
      bankFirst.body.message,
      'bankId can only be linked to an existing investment order; create the order first, then update with bankId',
    );
  });

  it('routes core-server does not have stay 404', async () => {
    const perOrder = await mock.call('GET', '/api/v1/wealth/investment-order/INV_ORD10000001/transactions?limit=1');
    assert.equal(perOrder.status, 404);
    assert.equal(perOrder.body.message, 'Cannot GET /api/v1/wealth/investment-order/INV_ORD10000001/transactions?limit=1');
    assert.equal((await mock.call('GET', '/api/v1/users/pan/pending')).status, 404);
    assert.equal((await mock.call('GET', '/api/v2/portfolio')).status, 404);
  });

  it('static and not-found wealth bodies', async () => {
    const reasons = await mock.call('GET', '/api/v1/wealth/investment-order/cancellation-reasons');
    assert.equal(reasons.body.customReasonMaxLength, 255);
    assert.deepEqual(
      reasons.body.reasons.map((r: { code: string }) => r.code),
      ['amount_not_available', 'start_new_sip', 'investment_or_withdrawal_delay', 'app_or_trust_issue', 'custom_reason'],
    );
    const mandate = await mock.call('GET', '/api/v1/wealth/investment-order/INV_ORD1/mandate/status');
    assert.deepEqual(mandate.body, { message: 'mandate not found', error: 'Not Found', statusCode: 404 });
    const kyc = await mock.call('GET', '/api/v1/wealth/kyc/evaluation');
    assert.deepEqual(kyc.body, { message: 'Pan number not found', error: 'Not Found', statusCode: 404 });
  });
});
