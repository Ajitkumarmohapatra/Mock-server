import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import net from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { startMock, type Mock } from './helpers.ts';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : path.endsWith('.ts') ? [path] : [];
  });
}

describe('offline isolation', () => {
  const hosts: string[] = [];
  const original = net.Socket.prototype.connect;
  let mock: Mock;

  before(async () => {
    net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
      const first = args[0] as { host?: string; port?: number } | number;
      hosts.push(typeof first === 'object' && first ? (first.host ?? 'localhost') : String(args[1] ?? 'localhost'));
      return (original as (...a: unknown[]) => net.Socket).apply(this, args);
    } as typeof net.Socket.prototype.connect;
    mock = await startMock('active-investor');
  });

  after(async () => {
    net.Socket.prototype.connect = original;
    await mock.close();
  });

  it('serves a full set of app reads and writes without any non-loopback connection', async () => {
    const paths = [
      '/api/v1/users/USR10000001',
      '/api/v1/users/USR10000001/bank-accounts',
      '/api/v1/wealth/investment-order',
      '/api/v1/wealth/portfolio/summary',
      '/api/v1/wealth/funds',
      '/api/v1/wealth/transactions?page=1&pageSize=100',
      '/api/v1/wealth/kyc/status',
      '/api/v1/lookup/ifsc?ifsc=HDFC0001234',
      '/api/v1/faqs?set=help_center',
      '/api/v1/lamf/serviceability',
    ];
    for (const path of paths) await mock.call('GET', path);
    await mock.call('POST', '/api/v1/bank/verification/initiate');
    await mock.call('POST', '/api/v1/auth/otp/request', { channel: 'mobile', identifier: '+919000000001' });
    assert.ok(hosts.length > 0);
    assert.deepEqual(hosts.filter((h) => !LOOPBACK.has(h)), []);
  });

  it('contains no outbound HTTP client or hard-coded partner host in server code', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      if (/\bhttps?\.request\(|\baxios\b|\bundici\b/.test(text)) offenders.push(`${file}: HTTP client`);
      if (!file.includes('dashboard') && /\bfetch\(/.test(text.replace(/<script>[\s\S]*?<\/script>/g, ''))) {
        offenders.push(`${file}: fetch`);
      }
      for (const match of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
        const host = match[1];
        if (!['localhost', '10.0.2.2'].includes(host) && !host.endsWith('.test')) offenders.push(`${file}: ${match[0]}`);
      }
    }
    assert.deepEqual(offenders, []);
  });
});
