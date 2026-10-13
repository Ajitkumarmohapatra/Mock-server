import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { endpoints, flows, resourceTypes } from '../src/catalogue/index.ts';
import { render } from '../src/engine/template.ts';

const CATALOGUE = fileURLToPath(new URL('../src/catalogue', import.meta.url));

describe('catalogue', () => {
  it('has unique endpoint ids and unique method + path pairs', () => {
    const ids = endpoints.map((endpoint) => endpoint.id);
    assert.equal(new Set(ids).size, ids.length);
    const routes = endpoints.map((endpoint) => `${endpoint.method} ${endpoint.path}`);
    assert.equal(new Set(routes).size, routes.length);
  });

  for (const endpoint of endpoints) {
    describe(endpoint.id, () => {
      it('has a default preset, unique preset ids and evidence on every preset', () => {
        const presetIds = endpoint.presets.map((preset) => preset.id);
        assert.equal(new Set(presetIds).size, presetIds.length, `duplicate preset ids: ${presetIds}`);
        assert.ok(presetIds.includes(endpoint.defaultPreset), `default ${endpoint.defaultPreset} missing`);
        for (const preset of endpoint.presets) {
          assert.ok(preset.source.length > 0, `${preset.id} has no source`);
          assert.ok(Number.isInteger(preset.status) && preset.status >= 100 && preset.status < 600, `${preset.id} status`);
          assert.match(preset.label, /^\d{3} /, `${preset.id} label should start with the HTTP status`);
        }
      });

      it('links to a known resource type', () => {
        if (endpoint.resource) assert.ok(resourceTypes.has(endpoint.resource.type), `unknown type ${endpoint.resource.type}`);
      });

      it('renders every preset against its sample object', () => {
        const type = endpoint.resource ? resourceTypes.get(endpoint.resource.type) : undefined;
        const res = type ? structuredClone(type.sample) : {};
        const ctx = {
          req: {},
          query: {},
          params: { id: 'x', isin: 'INF109K01761', tenant: 'mock' },
          res,
          list: type ? [res] : [],
          id: res.id ?? null,
          mock: 'http://localhost:8090',
        };
        for (const preset of endpoint.presets) {
          const body = render(preset.body, ctx);
          if (preset.status >= 200 && preset.status < 300 && preset.body !== undefined) {
            assert.notEqual(body, null, `${preset.id} renders to null`);
          }
          assert.doesNotMatch(JSON.stringify(body ?? null), /\{\{/, `${preset.id} left a placeholder unresolved`);
        }
      });
    });
  }

  it('keeps sample objects free of real-looking personal data', () => {
    const offenders: string[] = [];
    for (const name of readdirSync(CATALOGUE)) {
      const text = readFileSync(`${CATALOGUE}/${name}`, 'utf8');
      for (const match of text.matchAll(/\b[A-Z]{3}[PCHFATBLJG][A-Z]\d{4}[A-Z]\b/g)) {
        if (!['ABCPE1234F'].includes(match[0])) offenders.push(`${name}: PAN ${match[0]}`);
      }
      for (const match of text.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) {
        if (!/@example\.com$|@cybrilla\.com$/.test(match[0])) offenders.push(`${name}: email ${match[0]}`);
      }
      for (const match of text.matchAll(/(?<![\d.])[6-9]\d{9}(?![\d.])/g)) {
        const repeatedDigit = /^(\d)\1+$/.test(match[0]);
        if (!repeatedDigit && match[0] !== '9876543210') offenders.push(`${name}: mobile ${match[0]}`);
      }
    }
    assert.deepEqual(offenders, []);
  });

  it('covers every flow with at least one endpoint or object type', () => {
    for (const flow of flows) assert.ok(flow.endpoints.length > 0 || flow.resources.length > 0, flow.name);
  });
});
