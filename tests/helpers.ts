import { constants, createCipheriv, publicEncrypt, randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.ts';
import { mockPublicKey } from '../src/mock/envelope.ts';

export interface Mock {
  base: string;
  call: (method: string, path: string, body?: unknown) => Promise<{ status: number; body: any; headers: Headers }>;
  control: (path: string, body?: unknown) => Promise<any>;
  close: () => Promise<void>;
}

export const APP_HEADERS = {
  'Content-Type': 'application/json',
  client: 'blinkmoney-mobile',
  platform: 'ios',
  'app-env': 'uat',
  Authorization: 'Bearer mock-token',
};

export async function startMock(scenario = 'new-user'): Promise<Mock> {
  const server = createApp(scenario).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, {
      method,
      headers: APP_HEADERS,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }
    return { status: res.status, body: parsed as any, headers: res.headers };
  };
  const control = async (path: string, body?: unknown) => {
    const res = await fetch(`${base}/__mock/api/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return res.json();
  };
  await control('delay', { seconds: 0 });
  return {
    base,
    call,
    control,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

export function encrypt(payload: unknown) {
  const key = randomBytes(32);
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-256-cbc', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload)), cipher.final()]);
  const publicKey = `-----BEGIN PUBLIC KEY-----\n${mockPublicKey}\n-----END PUBLIC KEY-----`;
  const encryptedKey = publicEncrypt({ key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, key);
  return { encryptedKey: encryptedKey.toString('base64'), iv: iv.toString('base64'), encrypted: encrypted.toString('base64') };
}

export const PNG_SIGNATURE =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
