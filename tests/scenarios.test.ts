import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { SCENARIOS } from '../src/scenarios/index.ts';
import { API_VARIANTS } from '../src/variants/index.ts';
import { startMock, type Mock } from './helpers.ts';

const ORDERS = '/api/v1/wealth/investment-order';
const READS = [
  '/api/v1/users/USR10000001',
  '/api/v1/users/USR10000001/bank-accounts',
  ORDERS,
  '/api/v1/wealth/portfolio/summary',
  '/api/v1/wealth/holdings',
  '/api/v1/wealth/transactions?page=1&pageSize=100',
  '/api/v1/wealth/folios',
  '/api/v1/wealth/nominees',
];

let mock: Mock;
before(async () => (mock = await startMock()));
after(() => mock.close());

async function load(id: string) {
  await mock.control('scenario', { id });
  await mock.control('delay', { seconds: 0 });
}

async function get(path: string) {
  return (await mock.call('GET', path)).body;
}

describe('every starting scenario', () => {
  for (const scenario of SCENARIOS) {
    it(`${scenario.group} › ${scenario.title} loads with consistent data`, async () => {
      await load(scenario.id);
      for (const path of READS) assert.equal((await mock.call('GET', path)).status, 200, path);
      const summary = await get('/api/v1/wealth/portfolio/summary');
      const orders = await get(ORDERS);
      const total = orders.data.reduce((t: number, o: { currentValue: number | null }) => t + (o.currentValue ?? 0), 0);
      const paise = Math.abs(Math.round((total + (orders.other?.currentValue ?? 0)) * 100) - Math.round(summary.currentMarketValue * 100));
      assert.ok(paise <= orders.data.length + 1, `orders and summary differ by ${paise} paise`);
      for (const order of orders.data) assert.equal((await mock.call('GET', `${ORDERS}/${order.id}`)).status, 200);
      for (const w of summary.withdrawals) assert.equal((await mock.call('GET', `/api/v1/wealth/transactions/${w.id}`)).status, 200);
    });
  }
});

describe('scenario specifics', () => {
  it('KYC under review moves on to the signature step', async () => {
    await mock.control('scenario', { id: 'kyc-under-review' });
    assert.equal((await get('/api/v1/wealth/kyc/status')).nextStep, 'KYC_UNDER_REVIEW');
    await mock.control('delay', { seconds: 0 });
    assert.equal((await get('/api/v1/wealth/kyc/status')).nextStep, 'SIGNATURE_UPLOAD');
  });

  it('KYC with the registry counts as done but holds orders', async () => {
    await load('kyc-registry');
    assert.deepEqual(await get('/api/v1/wealth/kyc/evaluation'), { kycNeeded: false });
    assert.equal((await get('/api/v1/wealth/kyc/status')).message, 'KYC is already with the registry');
  });

  it('KYC failed is reported once, then restarts', async () => {
    await load('kyc-failed');
    assert.equal((await get('/api/v1/wealth/kyc/status')).errorCode, 'KYC_FAILED');
    assert.equal((await get('/api/v1/wealth/kyc/status')).nextStep, 'START_KYC');
  });

  it('missing wealth details route to compliance fields', async () => {
    await load('kyc-missing-details');
    const evaluation = await get('/api/v1/wealth/additional-details/evaluation');
    assert.equal(evaluation.complete, false);
    assert.ok(evaluation.missingFields.includes('marital_status'));
  });

  it('bank failure scenarios expose the right failure codes', async () => {
    const expected: Record<string, string> = { 'bank-rejected': 'BANK_REJECTED', 'bank-attempts-exceeded': 'ATTEMPTS_EXCEEDED' };
    for (const [id, code] of Object.entries(expected)) {
      await load(id);
      assert.equal((await get('/api/v1/users/USR10000001/bank-accounts'))[0].verification.failureCode, code);
    }
    await load('bank-not-initiated');
    const bank = (await get('/api/v1/users/USR10000001/bank-accounts'))[0];
    assert.equal((await get(`/api/v1/users/bank-accounts/${bank.id}/verification-status`)).status, 'NOT_INITIATED');
  });

  it('SIP status scenarios', async () => {
    const statuses: Record<string, string> = {
      'sip-needs-bank': 'amount_selected',
      'sip-bank-linked': 'bank_linked',
      'sip-autopay-approved': 'consent_pending',
      'sip-placing': 'consent_verified',
      'sip-live-first-debit': 'order_placed',
      'sip-failed': 'order_failed',
    };
    for (const [id, status] of Object.entries(statuses)) {
      await load(id);
      assert.equal((await get(ORDERS)).data[0].status, status, id);
    }
    await load('sip-cancelled-by-bank');
    assert.equal((await get(ORDERS)).data[0].cancellation.source, 'bank');
    await load('sip-installment-failed');
    assert.equal((await get('/api/v1/wealth/transactions')).data[0].status, 'failed');
  });

  it('lumpsum payment scenarios', async () => {
    await load('lumpsum-payment-in-progress');
    const id = (await get(ORDERS)).data[0].id;
    assert.equal((await mock.call('GET', `${ORDERS}/${id}/payment-url`)).body.message, 'A payment is already in progress for this investment order');
    await load('lumpsum-payment-failed');
    assert.deepEqual(await get(`${ORDERS}/${(await get(ORDERS)).data[0].id}/payment-status`), { status: 'FAILED' });
    await load('lumpsum-getting-invested');
    assert.equal((await get('/api/v1/wealth/portfolio/summary')).pendingInvestments[0].orderKind, 'lumpsum');
  });

  it('withdrawal phase scenarios', async () => {
    const phases: Record<string, string> = {
      'withdrawal-queued': 'queued',
      'withdrawal-processing': 'processing',
      'withdrawal-partly-paid': 'partly_paid_out',
      'withdrawal-not-accepted': 'not_accepted',
      'withdrawal-reversed': 'reversed',
    };
    for (const [id, phase] of Object.entries(phases)) {
      await load(id);
      assert.equal((await get('/api/v1/wealth/portfolio/summary')).withdrawals[0].phase, phase, id);
    }
    await load('withdrawal-late');
    assert.equal((await get('/api/v1/wealth/portfolio/summary')).withdrawals[0].isLate, true);
  });

  it('locked-in units show in holdings but not in withdrawable value', async () => {
    await load('locked-in-units');
    const holdings = await get('/api/v1/wealth/holdings');
    const summary = await get('/api/v1/wealth/portfolio/summary');
    assert.ok(holdings.totalCurrentMarketValue > summary.currentMarketValue);
  });
});

describe('API scenario catalogue', () => {
  it('covers every mocked route with unique, valid variants', async () => {
    const routes: string[] = (await mock.control('status')).routes;
    for (const route of routes) {
      const [method, path] = route.split(' ');
      assert.ok(API_VARIANTS.some((e) => e.method === method && e.path === path), `no API scenarios for ${route}`);
    }
    for (const endpoint of API_VARIANTS) {
      assert.ok(routes.includes(`${endpoint.method} ${endpoint.path}`), `${endpoint.method} ${endpoint.path} is not a mocked route`);
      const ids = endpoint.variants.map((v) => v.id);
      assert.equal(new Set(ids).size, ids.length, `duplicate variant ids on ${endpoint.path}`);
      for (const v of endpoint.variants) {
        assert.ok(v.status === 0 || (v.status >= 100 && v.status <= 599), `${endpoint.path} ${v.id} status`);
        assert.ok(v.label && v.expect, `${endpoint.path} ${v.id} needs a label and expect text`);
      }
    }
  });

  it('every variant is served exactly as catalogued', async () => {
    await load('active-investor');
    for (const endpoint of API_VARIANTS) {
      const path = endpoint.path.replace(/:[A-Za-z]+/g, 'X1');
      for (const v of endpoint.variants) {
        if (v.status === 0) continue;
        await mock.control('variants/apply', { method: endpoint.method, path: endpoint.path, id: v.id, once: true });
        const res = await mock.call(endpoint.method, path, endpoint.method === 'POST' ? {} : undefined);
        assert.equal(res.status, v.status, `${endpoint.method} ${endpoint.path} ${v.id}`);
        assert.deepEqual(res.body, JSON.parse(JSON.stringify(v.body)), `${endpoint.method} ${endpoint.path} ${v.id}`);
      }
    }
  });
});
