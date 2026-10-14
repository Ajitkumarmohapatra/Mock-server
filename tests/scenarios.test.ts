import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { findEndpoint } from '../src/catalogue/index.ts';
import { scenarios } from '../src/catalogue/scenarios.ts';
import { pageKinds } from '../src/pages/hosted.ts';
import { startMock, type Mock } from './helpers.ts';

describe('demo scenarios', () => {
  it('reference only real APIs, response types and page outcomes, with unique ids', () => {
    assert.equal(new Set(scenarios.map((scenario) => scenario.id)).size, scenarios.length);
    for (const scenario of scenarios) {
      for (const step of scenario.steps) {
        const endpoint = findEndpoint(step.endpoint);
        assert.ok(endpoint, `${scenario.id}: unknown API ${step.endpoint}`);
        assert.ok(endpoint.presets.some((preset) => preset.id === step.preset), `${scenario.id}: unknown preset ${step.preset}`);
      }
      for (const page of scenario.pages ?? []) {
        const kind = pageKinds.find((item) => item.kind === page.kind);
        assert.ok(kind, `${scenario.id}: unknown page ${page.kind}`);
        assert.ok(kind.outcomes.some((outcome) => outcome.id === page.outcome), `${scenario.id}: unknown outcome ${page.outcome}`);
      }
    }
  });

  describe('applying', () => {
    let mock: Mock;

    before(async () => {
      mock = await startMock();
    });

    after(async () => {
      await mock.close();
    });

    it('sets the PAN name-mismatch demo and resets everything else first', async () => {
      await mock.control('/endpoints/fp.mf_purchases.get/active', { presetId: 'failed_order_expiry' });
      await mock.control('/scenarios/pan_name_mismatch/apply', {});

      const detail = await mock.control('/endpoints/poa.pre_verifications.get');
      assert.deepEqual(detail.rules.active, { presetId: 'name_mismatch' });
      assert.deepEqual((await mock.control('/endpoints/decentro.data_pull')).rules.active, { presetId: 'no_record_found' });
      assert.deepEqual((await mock.control('/endpoints/decentro.pan_validate')).rules.active, { presetId: 'gateway_timeout' });
      const purchases = await mock.control('/endpoints/fp.mf_purchases.get');
      assert.deepEqual(purchases.rules.active, { presetId: purchases.defaultPreset }, 'earlier choices are reset');

      const listed = await mock.control('/scenarios');
      assert.equal(listed.active, 'pan_name_mismatch');
    });

    it('sets hosted page outcomes', async () => {
      await mock.control('/scenarios/payment_failed/apply', {});
      const settings = await mock.control('/pages/settings');
      assert.equal(settings.kinds.find((kind: { kind: string }) => kind.kind === 'checkout').outcome, 'insufficient_funds');
      assert.deepEqual((await mock.control('/endpoints/poa.pre_verifications.get')).rules.active, { presetId: 'completed_all_verified' });
    });

    it('rejects an unknown scenario', async () => {
      await assert.rejects(mock.control('/scenarios/nope/apply', {}), /Unknown scenario/);
    });
  });

  describe('tester-made scenarios', () => {
    let mock: Mock;
    let dir: string;
    const saved = () => JSON.parse(readFileSync(join(dir, 'scenarios.json'), 'utf8'));
    const draft = {
      title: 'Lumpsum pending then expired',
      group: 'QA',
      description: 'Checkout stays pending; order expires.',
      steps: [{ endpoint: 'fp.mf_purchases.get', preset: 'failed_order_expiry' }],
      pages: [{ kind: 'checkout', outcome: 'pending' }],
    };

    before(async () => {
      dir = mkdtempSync(join(tmpdir(), 'mock-scenarios-'));
      process.env.MOCK_DATA_DIR = dir;
      mock = await startMock();
    });

    after(async () => {
      await mock.close();
      delete process.env.MOCK_DATA_DIR;
      rmSync(dir, { recursive: true, force: true });
    });

    it('creates, stores, applies, edits and deletes a scenario', async () => {
      const created = await mock.control('/scenarios', draft);
      assert.equal(created.id, 'lumpsum_pending_then_expired');
      assert.equal(created.builtIn, false);
      assert.equal(saved().saved[0].title, draft.title, 'written to disk');

      const again = await mock.control('/scenarios', draft);
      assert.equal(again.id, 'lumpsum_pending_then_expired_2', 'same title gets a fresh id');

      await mock.control(`/scenarios/${created.id}/apply`, {});
      assert.deepEqual((await mock.control('/endpoints/fp.mf_purchases.get')).rules.active, { presetId: 'failed_order_expiry' });
      const pages = await mock.control('/pages/settings');
      assert.equal(pages.kinds.find((kind: { kind: string }) => kind.kind === 'checkout').outcome, 'pending');

      const edited = await mock.control(`/scenarios/${created.id}`, { ...draft, title: 'Renamed', pages: [] });
      assert.equal(edited.id, created.id, 'id is kept on edit');
      assert.equal(edited.title, 'Renamed');
      assert.deepEqual(edited.pages, []);

      const afterDelete = await mock.control(`/scenarios/${created.id}/delete`, {});
      assert.equal(afterDelete.active, null, 'deleting the applied scenario clears it');
      assert.ok(!afterDelete.scenarios.some((item: { id: string }) => item.id === created.id));
      assert.ok(!saved().saved.some((item: { id: string }) => item.id === created.id));
    });

    it('edits, hides and restores a built-in', async () => {
      const edited = await mock.control('/scenarios/payment_failed', { title: 'Payment fails (edited)', steps: [], pages: [{ kind: 'checkout', outcome: 'bank_declined' }] });
      assert.equal(edited.builtIn, true);
      assert.equal(edited.edited, true);

      await mock.control('/scenarios/payment_failed/delete', {});
      let list = await mock.control('/scenarios');
      assert.ok(!list.scenarios.some((item: { id: string }) => item.id === 'payment_failed'));
      assert.deepEqual(list.deleted.map((item: { id: string }) => item.id), ['payment_failed']);

      const restored = await mock.control('/scenarios/payment_failed/restore', {});
      assert.equal(restored.edited, false);
      assert.equal(restored.pages[0].outcome, 'insufficient_funds');
      list = await mock.control('/scenarios');
      assert.deepEqual(list.deleted, []);
    });

    it('rejects bad input', async () => {
      await assert.rejects(mock.control('/scenarios', { ...draft, title: ' ' }), /title/);
      await assert.rejects(mock.control('/scenarios', { ...draft, steps: [{ endpoint: 'fp.mf_purchases.get', preset: 'nope' }] }), /no response type/);
      await assert.rejects(
        mock.control('/scenarios', { ...draft, steps: [draft.steps[0], draft.steps[0]] }),
        /listed twice/,
      );
      await assert.rejects(mock.control('/scenarios', { ...draft, pages: [{ kind: 'checkout', outcome: 'nope' }] }), /no outcome/);
      await assert.rejects(mock.control('/scenarios', { ...draft, id: 'payment_failed' }), /already exists/);
      await assert.rejects(mock.control('/scenarios/nope/restore', {}), /not a built-in/);
    });

    it('captures the current setup as a draft', async () => {
      await mock.control('/reset-all', {});
      await mock.control('/endpoints/fp.mf_redemptions.get/active', { presetId: 'failed_folio_balance_under_lock_in' });
      await mock.control('/pages/settings', { kind: 'mandate', outcome: 'invalid_mpin' });
      const capture = await mock.control('/scenarios/capture');
      assert.deepEqual(capture.steps, [{ endpoint: 'fp.mf_redemptions.get', preset: 'failed_folio_balance_under_lock_in' }]);
      assert.deepEqual(capture.pages, [{ kind: 'mandate', outcome: 'invalid_mpin' }]);
    });
  });
});
