import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isLocalUrl, port } from './net.ts';

export interface PreflightCheck {
  key: string;
  level: 'ok' | 'warn' | 'error';
  message: string;
}

export interface PreflightResult {
  envPath: string;
  found: boolean;
  safe: boolean;
  checks: PreflightCheck[];
}

/** core-server's .env, read only. Override with CORE_SERVER_ENV=/path/to/core-server/.env */
export const coreServerEnvPath = resolve(process.env.CORE_SERVER_ENV ?? '../core-server/.env');

function parseEnv(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    values[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return values;
}

function baseUrlCheck(env: Record<string, string>, key: string): PreflightCheck {
  const value = env[key];
  if (!value) {
    return { key, level: 'error', message: `${key} is not set in core-server .env, so core-server takes it from AWS SSM and calls the REAL partner.` };
  }
  if (!isLocalUrl(value)) {
    return { key, level: 'error', message: `${key}=${value} is not local. core-server will call the real partner. Set it to http://localhost:${port}.` };
  }
  if (!value.includes(`:${port}`)) {
    return { key, level: 'warn', message: `${key}=${value} is local but not this mock's port ${port}.` };
  }
  return { key, level: 'ok', message: `${key}=${value}` };
}

export function runPreflight(): PreflightResult {
  if (!existsSync(coreServerEnvPath)) {
    return {
      envPath: coreServerEnvPath,
      found: false,
      safe: false,
      checks: [
        {
          key: 'CORE_SERVER_ENV',
          level: 'warn',
          message: `core-server .env not found at ${coreServerEnvPath}. Set CORE_SERVER_ENV to its path so the mock can check it.`,
        },
      ],
    };
  }

  const env = parseEnv(readFileSync(coreServerEnvPath, 'utf8'));
  const checks: PreflightCheck[] = [baseUrlCheck(env, 'FP_BASE_URL'), baseUrlCheck(env, 'FP_PRE_VER_BASE_URL')];

  const backend = env.BACKEND_DOMAIN;
  checks.push(
    !backend
      ? { key: 'BACKEND_DOMAIN', level: 'error', message: 'BACKEND_DOMAIN is not set, so partner callbacks point at the UAT backend. Set BACKEND_DOMAIN=http://localhost.' }
      : isLocalUrl(backend.includes('://') ? backend : `http://${backend}`)
        ? { key: 'BACKEND_DOMAIN', level: 'ok', message: `BACKEND_DOMAIN=${backend}` }
        : { key: 'BACKEND_DOMAIN', level: 'error', message: `BACKEND_DOMAIN=${backend} is not local; callbacks would go to that server.` },
  );

  const proxy = env.HTTPS_PROXY ?? env.https_proxy;
  checks.push(
    !proxy
      ? { key: 'HTTPS_PROXY', level: 'warn', message: `HTTPS_PROXY is not set: Decentro and Razorpay IFSC calls (hardcoded https URLs in core-server) go to the REAL services. Set HTTPS_PROXY=http://localhost:${port}.` }
      : isLocalUrl(proxy)
        ? { key: 'HTTPS_PROXY', level: 'ok', message: `HTTPS_PROXY=${proxy} (Decentro, Razorpay IFSC and any other https call core-server makes come to the mock)` }
        : { key: 'HTTPS_PROXY', level: 'error', message: `HTTPS_PROXY=${proxy} is not local.` },
  );
  const noProxy = env.NO_PROXY ?? env.no_proxy ?? '';
  if (proxy && !/localhost/.test(noProxy)) {
    checks.push({ key: 'NO_PROXY', level: 'warn', message: 'Set NO_PROXY=localhost,127.0.0.1 so core-server reaches the mock and itself directly.' });
  }

  const frontend = env.FRONTEND_DOMAIN;
  checks.push(
    frontend
      ? { key: 'FRONTEND_DOMAIN', level: 'ok', message: `FRONTEND_DOMAIN=${frontend}` }
      : { key: 'FRONTEND_DOMAIN', level: 'warn', message: 'FRONTEND_DOMAIN is not set; after callbacks core-server redirects to whatever SSM holds.' },
  );

  const environment = (env.ENVIRONMENT ?? '').toLowerCase();
  checks.push(
    environment === 'prod' || environment === 'production'
      ? { key: 'ENVIRONMENT', level: 'error', message: `ENVIRONMENT=${env.ENVIRONMENT}. Never run partner mocking against a production configuration.` }
      : { key: 'ENVIRONMENT', level: 'ok', message: `ENVIRONMENT=${env.ENVIRONMENT ?? '(unset, defaults to uat)'}` },
  );

  if ((env.NODE_ENV ?? '').toLowerCase() === 'production') {
    checks.push({ key: 'NODE_ENV', level: 'error', message: 'NODE_ENV=production in core-server .env.' });
  }

  return { envPath: coreServerEnvPath, found: true, safe: checks.every((item) => item.level !== 'error'), checks };
}
