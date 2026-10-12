import { AUTH_VARIANTS } from './auth.ts';
import { INVEST_VARIANTS } from './invest.ts';
import { ONBOARDING_VARIANTS } from './onboarding.ts';
import { PORTFOLIO_VARIANTS } from './portfolio.ts';
import type { EndpointVariants, Variant } from './types.ts';

const PUBLIC_PATHS = new Set([
  '/api/v1/auth/otp/request',
  '/api/v1/auth/otp/verify',
  '/api/v1/leads',
  '/api/v1/leads/install-referrer',
  '/api/v1/referrals/referrer',
  '/api/v1/faqs',
]);

const COMMON: Variant[] = [
  {
    id: 'server-error',
    label: 'Server error (500)',
    status: 500,
    body: { statusCode: 500, message: 'Internal server error' },
    expect: 'The screen shows its generic error or retry state.',
  },
  {
    id: 'rate-limited',
    label: 'Too many requests (429, Retry-After 30)',
    status: 429,
    body: { statusCode: 429, message: 'ThrottlerException: Too Many Requests' },
    expect: 'The app waits for the Retry-After period and shows its "too many requests" copy where it has one.',
  },
  {
    id: 'timeout',
    label: 'No response (timeout after 30 s)',
    status: 0,
    body: null,
    expect: 'The request hangs; after the app timeout (30 s) it shows its timeout or offline state.',
  },
  {
    id: 'network-error',
    label: 'Connection dropped (network error)',
    status: 0,
    body: null,
    expect: 'The app treats it as offline / network unavailable.',
  },
];

const AUTH_ERRORS: Variant[] = [
  {
    id: 'unauthorized',
    label: 'Not logged in (401)',
    status: 401,
    body: { message: 'Unauthorized', statusCode: 401 },
    expect: 'The app logs out and shows the login drawer (background calls like device reports just drop).',
  },
  {
    id: 'session-expired',
    label: 'Session expired or logged in elsewhere (401)',
    status: 401,
    body: { message: 'Session expired or invalidated', error: 'Unauthorized', statusCode: 401 },
    expect: 'The app logs out and shows the login drawer.',
  },
];

function withCommon(endpoint: EndpointVariants): EndpointVariants {
  const extra = PUBLIC_PATHS.has(endpoint.path) ? COMMON : [...COMMON, ...AUTH_ERRORS];
  const ids = new Set(endpoint.variants.map((v) => v.id));
  return { ...endpoint, variants: [...endpoint.variants, ...extra.filter((v) => !ids.has(v.id))] };
}

export const API_VARIANTS: EndpointVariants[] = [
  ...AUTH_VARIANTS,
  ...ONBOARDING_VARIANTS,
  ...INVEST_VARIANTS,
  ...PORTFOLIO_VARIANTS,
].map(withCommon);

export function findVariant(method: string, path: string, id: string): Variant | undefined {
  return API_VARIANTS.find((e) => e.method === method && e.path === path)?.variants.find((v) => v.id === id);
}
