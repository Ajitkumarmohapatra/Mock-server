import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import net from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { startMock, type Mock } from './helpers.ts';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);
/** The only files allowed to make HTTP calls, both to a local core-server only. */
const OUTBOUND_ALLOWED = ['webhooks.ts', 'hosted.ts'];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : path.endsWith('.ts') ? [path] : [];
  });
}

describe('never reaches a real partner', () => {
  const hosts: string[] = [];
  const original = net.Socket.prototype.connect;
  let mock: Mock;

  before(async () => {
    net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
      const first = args[0] as { host?: string } | number;
      hosts.push(typeof first === 'object' && first ? (first.host ?? 'localhost') : String(args[1] ?? 'localhost'));
      return (original as (...a: unknown[]) => net.Socket).apply(this, args);
    } as typeof net.Socket.prototype.connect;
    mock = await startMock();
  });

  after(async () => {
    net.Socket.prototype.connect = original;
    await mock.close();
  });

  it('answers partner calls, including unknown routes, without any non-loopback connection', async () => {
    await mock.call('POST', '/v2/auth/cybrillapoa/token', 'client_id=a&client_secret=b&grant_type=client_credentials', {
      'content-type': 'application/x-www-form-urlencoded',
    });
    const created = await mock.call('POST', '/poa/pre_verifications', { investor_identifier: 'ABCPE1234F', pan: { value: 'ABCPE1234F' } });
    await mock.call('GET', `/poa/pre_verifications/${created.body.id}`);
    const unknown = await mock.call('GET', '/v2/something_not_mocked');
    assert.equal(unknown.status, 501);
    assert.ok(hosts.length > 0);
    assert.deepEqual(hosts.filter((host) => !LOOPBACK.has(host)), []);
  });

  it('has no HTTP client outside the two local-only senders, and those check isLocalUrl', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      if (/\bhttps?\.(request|get)\(|from ['"](axios|undici|node-fetch|got)['"]|require\(['"](axios|undici)['"]\)/.test(text)) {
        offenders.push(`${file}: HTTP client`);
      }
      const allowed = OUTBOUND_ALLOWED.some((name) => file.endsWith(name));
      const serverCode = text.replace(/<script>[\s\S]*?<\/script>/g, '');
      if (/\bfetch\(/.test(serverCode)) {
        if (!allowed) offenders.push(`${file}: fetch`);
        else if (!/isLocalUrl\(/.test(text)) offenders.push(`${file}: fetch without isLocalUrl guard`);
      }
    }
    assert.deepEqual(offenders, []);
  });
});
