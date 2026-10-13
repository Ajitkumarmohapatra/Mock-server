import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { startMock, type Mock } from './helpers.ts';

function readBody(stream: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let text = '';
    stream.on('data', (chunk) => (text += chunk));
    stream.on('end', () => resolve(text));
  });
}

/** What core-server's axios sends with HTTPS_PROXY set: plain HTTP, absolute-form request line. */
function viaProxy(mockBase: string, method: string, target: string, body?: unknown): Promise<{ status: number; body: any }> {
  const { port } = new URL(mockBase);
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path: target, headers: { host: new URL(target).host, 'content-type': 'application/json' } }, async (res) => {
      const text = await readBody(res);
      resolve({ status: res.statusCode ?? 0, body: text ? JSON.parse(text) : null });
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

describe('Decentro through HTTPS_PROXY', () => {
  const callbacks: string[] = [];
  let core: Server;
  let mock: Mock;

  before(async () => {
    core = createServer(async (req, res) => {
      if (req.url === '/api/v1/decentro/rpd/callback') callbacks.push(await readBody(req));
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"acknowledged":true}');
    });
    core.listen(0, '127.0.0.1');
    await once(core, 'listening');
    process.env.CORE_SERVER_URL = `http://127.0.0.1:${(core.address() as AddressInfo).port}`;
    mock = await startMock();
  });

  after(async () => {
    await mock.close();
    core.close();
  });

  it('answers the PAN validate API for the in.decentro.tech host', async () => {
    const reply = await viaProxy(mock.base, 'POST', 'https://in.decentro.tech/kyc/public_registry/validate', {
      reference_id: 'r1',
      document_type: 'PAN_DETAILED_COMPLETE',
      id_number: 'ABCPE1234F',
      consent: 'Y',
      consent_purpose: 'for bank account purpose only',
    });
    assert.equal(reply.status, 200);
    assert.equal(reply.body.kycStatus, 'SUCCESS');
    assert.equal(reply.body.kycResult.idNumber, 'ABCPE1234F');
  });

  it('runs reverse penny drop: intent, UPI page, status poll and callback', async () => {
    const intent = await viaProxy(mock.base, 'POST', 'https://api.decentro.tech/v3/payments/rpd/intent', {
      reference_id: 'refabc',
      consumer_urn: 'urn1',
      expiry_time: 60,
      generate_qr: false,
      generate_psp_uri: false,
    });
    assert.equal(intent.status, 200);
    const txnId = intent.body.decentro_txn_id;
    assert.match(String(txnId), /^[0-9a-f]{32}$/);
    assert.match(intent.body.data.validation_link, new RegExp(`/mock-pages/upi/${txnId}$`));

    const status = `https://api.decentro.tech/v3/payments/transaction/status?decentro_txn_id=${txnId}`;
    assert.equal((await viaProxy(mock.base, 'GET', status)).body.data.transaction_status, 'PENDING');

    const done = await mock.call('POST', `/mock-pages/upi/${txnId}/complete`, { outcome: 'success' });
    assert.equal(done.body.error, null);

    const after = await viaProxy(mock.base, 'GET', status);
    assert.equal(after.body.data.transaction_status, 'SUCCESS');
    assert.equal(after.body.data.request_decentro_txn_id, txnId);
    assert.ok(after.body.data.payer_account_number);

    assert.equal(callbacks.length, 1);
    const callback = JSON.parse(callbacks[0]);
    assert.equal(callback.decentro_txn_id, txnId);
    assert.equal(callback.transaction_status, 'SUCCESS');
  });

  it('serves the Razorpay IFSC lookup', async () => {
    const reply = await viaProxy(mock.base, 'GET', 'https://ifsc.razorpay.com/HDFC0000001');
    assert.equal(reply.status, 200);
    assert.equal(reply.body.IFSC, 'HDFC0000001');
  });

  it('fails closed for any other proxied host, naming it', async () => {
    const reply = await viaProxy(mock.base, 'POST', 'https://api.example-partner.in/v1/anything', {});
    assert.equal(reply.status, 501);
    assert.match(reply.body.error.message, /api\.example-partner\.in\/v1\/anything/);
  });

  it('does not answer a Decentro path when it is called directly instead of through the proxy', async () => {
    const reply = await mock.call('POST', '/kyc/public_registry/validate', {});
    assert.equal(reply.status, 501);
  });
});
