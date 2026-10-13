import { networkInterfaces } from 'node:os';

export const port = Number(process.env.PORT ?? 8090);

/** Base URL the browser uses for hosted partner pages (DigiLocker, eSign, mandate, checkout). */
export const publicUrl = (process.env.MOCK_PUBLIC_URL ?? `http://localhost:${port}`).replace(/\/+$/, '');

/** Where core-server listens; webhooks are delivered here. */
export const coreServerUrl = (process.env.CORE_SERVER_URL ?? 'http://localhost:8080').replace(/\/+$/, '');

export function lanAddresses(): string[] {
  const found: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) found.push(net.address);
    }
  }
  return found;
}

const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|\[?::1\]?|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[\w-]+\.local)$/i;

/** Loopback or private-network host; the mock never calls anything else. */
export function isLocalUrl(value: string): boolean {
  try {
    return LOCAL_HOST.test(new URL(value).hostname);
  } catch {
    return false;
  }
}
