import assert from 'node:assert/strict';
import { request } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { startMock, type Mock } from './helpers.ts';

function viaProxy(base: string, host: string, body: unknown): Promise<{ status: number; body: any }> {
  const { port } = new URL(base);
  return new Promise((resolve, reject) => {
    const req = request({
      host: '127.0.0.1',
      port,
      method: 'POST',
      path: `https://${host}/1/upload`,
      headers: { host, 'content-type': 'application/json' },
    }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(text) }));
    });
    req.on('error', reject);
    req.end(JSON.stringify(body));
  });
}

describe('new partner routes', () => {
  let mock: Mock;
  before(async () => { mock = await startMock(); });
  after(async () => { await mock.close(); });

  it('answers CleverTap uploads only on the configured proxied host', async () => {
    const payload = { d: [{ identity: 'user-1', type: 'event', evtName: 'Signed up', ts: 1760410800 }] };
    const reply = await viaProxy(mock.base, 'in1.api.clevertap.com', payload);
    assert.equal(reply.status, 200);
    assert.deepEqual(reply.body, { status: 'success', processed: 1, unprocessed: [] });

    assert.equal((await viaProxy(mock.base, 'other.api.clevertap.com', payload)).status, 501);
    assert.equal((await mock.call('POST', '/1/upload', payload)).status, 501);
  });

  it('masks CleverTap identities in the dashboard request log', async () => {
    await viaProxy(mock.base, 'in1.api.clevertap.com', {
      d: [{ identity: 'user-private-1234', type: 'profile', profileData: { Name: 'Test Investor' } }],
    });
    const logs = await mock.control('/logs');
    const upload = logs.findLast((entry: any) => entry.scenario === 'clevertap.upload');
    assert.equal(upload.request.d[0].identity, '****1234');
    assert.equal(upload.request.d[0].profileData.Name, '****stor');
  });

  it('creates a bank lookup and returns the same object on a later GET', async () => {
    const input = {
      source_ref_id: 'lookup-1',
      phone_number: '1111111111',
      consent: { collected_at: '2026-10-14T10:00:00', text: 'Test consent', mode: 'checkbox', ip_address: '127.0.0.1' },
    };
    const created = await mock.call('POST', '/v2/bank_account_lookups', input);
    assert.equal(created.status, 200);
    assert.match(created.body.id, /^bal_/);
    assert.equal(created.body.object, 'bank_account_lookup');
    assert.equal(created.body.status, 'success');
    assert.equal(created.body.source_ref_id, input.source_ref_id);
    assert.equal(created.body.phone_number, input.phone_number);
    assert.deepEqual(created.body.consent, input.consent);
    assert.deepEqual(created.body.data, {
      account_holder_name: 'Test Investor',
      account_number: '50100012347264',
      ifsc_code: 'HDFC0000001',
      type: 'savings',
    });

    const fetched = await mock.call('GET', `/v2/bank_account_lookups/${created.body.id}`);
    assert.equal(fetched.status, 200);
    assert.deepEqual(fetched.body, created.body);
  });
});
