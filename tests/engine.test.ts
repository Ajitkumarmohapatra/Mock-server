import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { render } from '../src/engine/template.ts';
import { startMock, type Mock } from './helpers.ts';

describe('template', () => {
  it('keeps the type of a whole-string placeholder and interpolates inline ones', () => {
    const ctx = { res: { amount: 5000, consent: { mobile: '9999999999' } } };
    assert.deepEqual(render({ amount: '{{res.amount}}', text: 'Rs {{res.amount}}', consent: '{{res.consent}}' }, ctx), {
      amount: 5000,
      text: 'Rs 5000',
      consent: { mobile: '9999999999' },
    });
  });

  it('spreads the stored object then overrides keys', () => {
    assert.deepEqual(render({ '...': '{{res}}', state: 'failed' }, { res: { id: 'mfp_1', state: 'submitted' } }), { id: 'mfp_1', state: 'failed' });
  });

  it('maps arrays with $each and keeps null when there is nothing to map', () => {
    const template = { $each: '{{res.items}}', as: { value: '{{item.v}}', status: 'verified' } };
    assert.deepEqual(render(template, { res: { items: [{ v: 1 }, { v: 2 }] } }), [
      { value: 1, status: 'verified' },
      { value: 2, status: 'verified' },
    ]);
    assert.equal(render(template, { res: { items: null } }), null);
  });
});

describe('response control', () => {
  let mock: Mock;
  const getId = 'poa.pre_verifications.get';

  before(async () => {
    mock = await startMock();
  });

  after(async () => {
    await mock.close();
  });

  async function newPreVerification(): Promise<string> {
    const created = await mock.call('POST', '/poa/pre_verifications', {
      investor_identifier: 'ABCPE1234F',
      pan: { value: 'ABCPE1234F' },
      name: { value: 'Asha Rao' },
      date_of_birth: { value: '1991-02-03' },
    });
    assert.equal(created.status, 200);
    assert.equal(created.body.status, 'accepted');
    assert.equal(created.body.name.value, 'Asha Rao');
    return created.body.id;
  }

  it('remembers created objects and answers GET with the default preset', async () => {
    const id = await newPreVerification();
    const fetched = await mock.call('GET', `/poa/pre_verifications/${id}`);
    assert.equal(fetched.body.id, id);
    assert.equal(fetched.body.status, 'completed');
    assert.equal(fetched.body.name.value, 'Asha Rao');
    assert.equal(fetched.body.pan.status, 'verified');
  });

  it('switches the active preset and restores the default on reset', async () => {
    const id = await newPreVerification();
    await mock.control(`/endpoints/${getId}/active`, { presetId: 'pan_aadhaar_not_linked' });
    assert.equal((await mock.call('GET', `/poa/pre_verifications/${id}`)).body.pan.code, 'aadhaar_not_linked');
    await mock.control(`/endpoints/${getId}/reset`, {});
    assert.equal((await mock.call('GET', `/poa/pre_verifications/${id}`)).body.pan.code, null);
  });

  it('uses an edited preset, and "restore original" brings the catalogue body back', async () => {
    const id = await newPreVerification();
    await mock.control(`/endpoints/${getId}/preset-edit`, {
      presetId: 'completed_all_verified',
      status: 200,
      headers: { 'x-qa': 'edited' },
      bodyText: JSON.stringify({ '...': '{{res}}', status: 'completed', readiness: { status: 'failed', code: 'qa_custom', reason: null, modification: null } }),
    });
    const edited = await mock.call('GET', `/poa/pre_verifications/${id}`);
    assert.equal(edited.body.readiness.code, 'qa_custom');
    assert.equal(edited.headers.get('x-qa'), 'edited');
    await mock.control(`/endpoints/${getId}/preset-restore`, { presetId: 'completed_all_verified' });
    assert.equal((await mock.call('GET', `/poa/pre_verifications/${id}`)).body.readiness.status, 'verified');
  });

  it('rejects an edit whose body is not valid JSON', async () => {
    await assert.rejects(
      mock.control(`/endpoints/${getId}/preset-edit`, { presetId: 'completed_all_verified', status: 200, headers: {}, bodyText: '{ not json' }),
      /not valid JSON/,
    );
  });

  it('serves a one-time response only once', async () => {
    const id = await newPreVerification();
    await mock.control(`/endpoints/${getId}/once`, { choice: { presetId: 'name_mismatch' } });
    assert.equal((await mock.call('GET', `/poa/pre_verifications/${id}`)).body.name.code, 'mismatch');
    assert.equal((await mock.call('GET', `/poa/pre_verifications/${id}`)).body.name.code, null);
  });

  it('plays a sequence per object and repeats the last step', async () => {
    await mock.control(`/endpoints/${getId}/sequence`, {
      steps: [{ presetId: 'accepted_in_progress' }, { presetId: 'accepted_in_progress' }, { presetId: 'completed_all_verified' }],
      perResource: true,
    });
    const first = await newPreVerification();
    const second = await newPreVerification();
    const states = [];
    for (let call = 0; call < 4; call += 1) states.push((await mock.call('GET', `/poa/pre_verifications/${first}`)).body.status);
    assert.deepEqual(states, ['accepted', 'accepted', 'completed', 'completed']);
    assert.equal((await mock.call('GET', `/poa/pre_verifications/${second}`)).body.status, 'accepted');
    await mock.control(`/endpoints/${getId}/sequence`, { steps: [] });
  });

  it('pins one object to a response without touching others', async () => {
    const pinned = await newPreVerification();
    const other = await newPreVerification();
    await mock.control(`/endpoints/${getId}/pin`, { resourceId: pinned, choice: { presetId: 'dob_mismatch' } });
    assert.equal((await mock.call('GET', `/poa/pre_verifications/${pinned}`)).body.date_of_birth.code, 'mismatch');
    assert.equal((await mock.call('GET', `/poa/pre_verifications/${other}`)).body.date_of_birth.code, null);
  });

  it('serves a QA custom response for every call', async () => {
    await mock.control(`/endpoints/${getId}/active`, { custom: { status: 503, headers: {}, bodyText: '{"error":{"message":"down for QA","status":503}}' } });
    const reply = await mock.call('GET', '/poa/pre_verifications/pv_anything');
    assert.equal(reply.status, 503);
    assert.equal(reply.body.error.message, 'down for QA');
    await mock.control(`/endpoints/${getId}/reset`, {});
  });

  it('rate-limits every Nth call with the real 429 body', async () => {
    await mock.control(`/endpoints/${getId}/settings`, { network: 'rate_limit', rateLimitEvery: 2, delayMs: 0 });
    const statuses = [];
    for (let call = 0; call < 4; call += 1) statuses.push((await mock.call('GET', '/poa/pre_verifications/pv_x')).status);
    assert.equal(statuses.filter((status) => status === 429).length, 2);
    await mock.control(`/endpoints/${getId}/reset`, {});
  });

  it('answers unknown partner routes locally with 501', async () => {
    const reply = await mock.call('DELETE', '/v2/investor_profiles/invp_x');
    assert.equal(reply.status, 501);
    assert.equal(reply.body.error.code, 'mock_route_not_found');
  });

  it('turns malformed JSON into the partner error body', async () => {
    const response = await fetch(`${mock.base}/poa/pre_verifications`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error.message, /Invalid JSON string/);
  });
});
