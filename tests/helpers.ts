import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

export interface Reply {
  status: number;
  headers: Headers;
  body: any;
}

export interface Mock {
  base: string;
  call(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Reply>;
  control(path: string, body?: unknown): Promise<any>;
  close(): Promise<void>;
}

async function read(response: Response): Promise<Reply> {
  const text = await response.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, headers: response.headers, body };
}

/** Starts the mock on a random loopback port. Set env (CORE_SERVER_URL...) before calling. */
export async function startMock(): Promise<Mock> {
  process.env.MOCK_NO_OPEN = '1';
  const { createApp } = await import('../src/app.ts');
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    base,
    async call(method, path, body, headers = {}) {
      const isForm = headers['content-type']?.includes('x-www-form-urlencoded');
      const response = await fetch(base + path, {
        method,
        headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
        body: body === undefined ? undefined : isForm ? String(body) : JSON.stringify(body),
      });
      return read(response);
    },
    async control(path, body) {
      const response = await fetch(`${base}/__mock/api${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const reply = await read(response);
      if (reply.status >= 400) throw new Error(`control ${path} -> ${reply.status} ${JSON.stringify(reply.body)}`);
      return reply.body;
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
