import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { startMock, type Mock } from './helpers.ts';

interface Received {
  method: string;
  url: string;
  body: string;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let text = '';
    req.on('data', (chunk) => (text += chunk));
    req.on('end', () => resolve(text));
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('hosted checkout page (fake core-server on loopback)', () => {
  const received: Received[] = [];
  let core: Server;
  let coreUrl: string;
  let mock: Mock;

  before(async () => {
    core = createServer(async (req, res) => {
      received.push({ method: req.method ?? '', url: req.url ?? '', body: await readBody(req) });
      if (req.url?.startsWith('/api/v1/wealth/payment/callback')) {
        res.writeHead(302, { location: 'http://localhost:8081/wealth/sip/payment-status?investmentOrderId=INV1' }).end();
      } else {
        res.writeHead(200, { 'content-type': 'application/json' }).end('{"status":"received","duplicate":false}');
      }
    });
    core.listen(0, '127.0.0.1');
    await once(core, 'listening');
    coreUrl = `http://127.0.0.1:${(core.address() as AddressInfo).port}`;
    process.env.CORE_SERVER_URL = coreUrl;
    mock = await startMock();
  });

  after(async () => {
    await mock.close();
    core.close();
  });

  it('sends the partner postback, follows the backend redirect, and keeps GET and webhook consistent', async () => {
    const purchase = await mock.call('POST', '/v2/mf_purchases', {
      mf_investment_account: 'mfia_test',
      amount: '5000.00',
      scheme: 'INF109K01761',
      user_ip: '10.0.0.1',
    });
    assert.equal(purchase.status, 200);
    const payment = await mock.call('POST', '/api/pg/payments/netbanking', {
      amc_order_ids: [purchase.body.old_id],
      payment_postback_url: `${coreUrl}/api/v1/wealth/payment/callback?investmentOrderId=INV1`,
      bank_account_id: 7580,
      provider_name: 'ondc',
      method: 'UPI',
    });
    assert.equal(payment.status, 200);
    assert.match(payment.body.token_url, new RegExp(`/mock-pages/checkout/${payment.body.id}$`));

    const page = await fetch(`${mock.base}/mock-pages/checkout/${payment.body.id}`);
    assert.match(await page.text(), /FAKE PARTNER PAGE/);

    const done = await mock.call('POST', `/mock-pages/checkout/${payment.body.id}/complete`, { outcome: 'insufficient_funds' });
    assert.equal(done.body.error, null);
    assert.equal(done.body.next, 'http://localhost:8081/wealth/sip/payment-status?investmentOrderId=INV1');

    const postback = received.find((item) => item.url.startsWith('/api/v1/wealth/payment/callback'));
    assert.ok(postback, 'postback reached core-server');
    const form = new URLSearchParams(postback.body);
    assert.equal(form.get('paymentId'), String(payment.body.id));
    assert.equal(form.get('status'), 'failure');
    assert.equal(form.get('failureCode'), 'insufficient_funds');

    const fetched = await mock.call('GET', `/api/pg/payments/${payment.body.id}`);
    assert.equal(fetched.body.status, 'FAILED', 'GET follows the page outcome, not the active "success" preset');
    assert.equal(fetched.body.failure_code, 'insufficient_funds');

    await sleep(2000);
    const webhook = received.find((item) => item.url === '/api/v1/fp/webhook/events');
    assert.ok(webhook, 'payment.failed webhook delivered');
    const event = JSON.parse(webhook.body);
    assert.equal(event.type, 'payment.failed');
    assert.equal(event.object, 'event');
    assert.match(event.id, /^evt_[0-9A-Za-z]{27}$/);
    assert.equal(event.data.object.id, payment.body.id);
  });

  it('approves a mandate: postback, APPROVED on GET, mandate.approved webhook', async () => {
    const mandate = await mock.call('POST', '/api/pg/mandates', { mandate_type: 'UPI', bank_account_id: 7580, mandate_limit: 5000, provider_name: 'CYBRILLAPOA' });
    assert.equal(typeof mandate.body.id, 'number');
    await mock.control('/endpoints/pg.mandates.get/active', { presetId: 'created' });
    const auth = await mock.call('POST', '/api/pg/payments/emandate/auth', {
      mandate_id: mandate.body.id,
      payment_postback_url: `${coreUrl}/api/v1/wealth/mandate/payment/callback?investmentOrderId=INV3`,
    });
    assert.match(auth.body.token_url, /\/mock-pages\/mandate\/\d+$/);

    const done = await mock.call('POST', `/mock-pages/mandate/${auth.body.id}/complete`, { outcome: 'approved' });
    assert.equal(done.body.error, null);
    const postback = received.find((item) => item.url.startsWith('/api/v1/wealth/mandate/payment/callback'));
    assert.ok(postback);
    assert.equal(new URLSearchParams(postback.body).get('status'), 'success');
    assert.equal((await mock.call('GET', `/api/pg/mandates/${mandate.body.id}`)).body.mandate_status, 'APPROVED');

    await sleep(2000);
    const event = received.filter((item) => item.url === '/api/v1/fp/webhook/events').map((item) => JSON.parse(item.body)).find((item) => item.type === 'mandate.approved');
    assert.ok(event, 'mandate.approved delivered');
    assert.equal(event.data.object.id, mandate.body.id);
  });

  it('runs the KYC DigiLocker callback with the status query and stores the fetched proof', async () => {
    const form = await mock.call('POST', '/poa/kyc_forms', {
      type: 'fresh',
      pan: 'ABCPE1234F',
      name: 'Test User',
      date_of_birth: '1990-01-01',
      proof_details_callback_url: `${coreUrl}/api/v1/wealth/kyc/identity/callback?kycId=KYC1`,
      esign_callback_url: `${coreUrl}/api/v1/wealth/kyc/esign/callback?kycId=KYC1`,
    });
    assert.equal(form.status, 200);
    const created = await mock.call('GET', `/poa/kyc_forms/${form.body.id}`);
    assert.match(created.body.proof_details.fetch_url, new RegExp(`/mock-pages/digilocker/${form.body.id}$`));

    await mock.call('POST', `/mock-pages/digilocker/${form.body.id}/complete`, { outcome: 'success' });
    const callback = received.find((item) => item.url.startsWith('/api/v1/wealth/kyc/identity/callback'));
    assert.ok(callback);
    const query = new URL(callback.url, 'http://x').searchParams;
    assert.equal(query.get('kycId'), 'KYC1');
    assert.equal(query.get('status'), 'successful');
    assert.equal((await mock.call('GET', `/poa/kyc_forms/${form.body.id}`)).body.proof_details.status, 'fetched');
  });

  it('rejects page ids that are not plain partner ids', async () => {
    const page = await fetch(`${mock.base}/mock-pages/checkout/${encodeURIComponent('</script><script>alert(1)</script>')}`);
    assert.equal(page.status, 404);
  });

  it('refuses to call back to a non-local backend', async () => {
    const payment = await mock.call('POST', '/api/pg/payments/netbanking', {
      amc_order_ids: [1],
      payment_postback_url: 'https://prod.blinkmoney.in/api/v1/wealth/payment/callback?investmentOrderId=INV2',
      bank_account_id: 1,
      provider_name: 'ondc',
      method: 'UPI',
    });
    const done = await mock.call('POST', `/mock-pages/checkout/${payment.body.id}/complete`, { outcome: 'success' });
    assert.match(done.body.error, /not local/);
    assert.equal(done.body.next, null);
  });
});
