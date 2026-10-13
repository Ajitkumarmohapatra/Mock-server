import { gatewayNotFound, rateLimited, serverError, serviceUnavailable } from './common.ts';
import type { Endpoint, Flow, Preset } from './types.ts';

const TOKEN_HEADERS = {
  'x-ratelimit-limit-second': '10',
  'x-ratelimit-limit-minute': '600',
  'x-ratelimit-limit-hour': '36000',
};

function tokenOk(scope: string, source: Preset['source']): Preset {
  return {
    id: 'ok',
    label: `200 Token issued (scope "${scope}")`,
    source,
    status: 200,
    headers: TOKEN_HEADERS,
    body: {
      access_token: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.mock-{{hex32}}.mock-signature',
      expires_in: 1800,
      refresh_expires_in: 0,
      token_type: 'Bearer',
      'not-before-policy': 0,
      scope,
    },
    note: 'core-server caches the token in fp_tokens for 25 minutes and ignores expires_in.',
  };
}

const keycloakErrors: Preset[] = [
  {
    id: 'invalid_client',
    label: '401 invalid_client (unknown client / wrong realm)',
    source: ['sandbox'],
    status: 401,
    headers: TOKEN_HEADERS,
    body: { error: 'invalid_client', error_description: 'Invalid client or Invalid client credentials' },
    note: 'What s.finprim.com returns for the cybrillapoa path core-server calls with sandbox POA credentials.',
  },
  {
    id: 'unauthorized_client',
    label: '401 unauthorized_client (wrong secret)',
    source: ['sandbox'],
    status: 401,
    headers: TOKEN_HEADERS,
    body: { error: 'unauthorized_client', error_description: 'Invalid client or Invalid client credentials' },
  },
  {
    id: 'missing_grant_type',
    label: '400 invalid_request: missing grant_type',
    source: ['sandbox'],
    status: 400,
    headers: TOKEN_HEADERS,
    body: { error: 'invalid_request', error_description: 'Missing form parameter: grant_type' },
  },
  {
    id: 'direct_grants_not_allowed',
    label: '400 unauthorized_client: direct access grants not allowed',
    source: ['sandbox'],
    status: 400,
    headers: TOKEN_HEADERS,
    body: { error: 'unauthorized_client', error_description: 'Client not allowed for direct access grants' },
  },
  {
    id: 'realm_does_not_exist',
    label: '404 Realm does not exist (unknown tenant)',
    source: ['sandbox'],
    status: 404,
    headers: TOKEN_HEADERS,
    body: { error: 'Realm does not exist' },
  },
  rateLimited,
  gatewayNotFound,
  serverError,
  serviceUnavailable,
];

const reads = ['access_token'];

const tenantToken: Endpoint = {
  id: 'auth.tenant_token',
  flow: 'Auth',
  partner: 'FP',
  method: 'POST',
  path: '/v2/auth/:tenant/token',
  title: 'Tenant access token',
  caller: 'AuthService.getAccessToken (fintech-primitives/services/auth.service.ts:25)',
  trigger: 'First FP call, then whenever the cached fp_tokens row is older than 25 min',
  reads,
  docs: 'https://fintechprimitives.com/docs/api/#tenant-authentication',
  defaultPreset: 'ok',
  presets: [tokenOk('default', ['docs', 'code']), ...keycloakErrors],
};

const poaToken: Endpoint = {
  id: 'auth.poa_token',
  flow: 'Auth',
  partner: 'Cybrilla POA',
  method: 'POST',
  path: '/v2/auth/cybrillapoa/token',
  title: 'POA (Cybrilla) access token',
  caller: 'AuthService.getPreVerificationAccessToken (fintech-primitives/services/auth.service.ts:85)',
  trigger: 'First /poa/* call (pre-verification, KYC forms), then every 25 min',
  reads,
  docs: 'https://poa.cybrilla.com/docs/additional-apis/authn',
  defaultPreset: 'ok',
  presets: [tokenOk('partner', ['sandbox']), ...keycloakErrors],
};

/** Docs and sandbox use the cybrillarta realm; core-server calls cybrillapoa. Both are accepted. */
const poaTokenRta: Endpoint = {
  ...poaToken,
  id: 'auth.poa_token_rta',
  path: '/v2/auth/cybrillarta/token',
  title: 'POA access token (cybrillarta realm)',
  caller: 'Not called by core-server today (it uses cybrillapoa); kept because docs and sandbox use this realm',
};

export const authFlow: Flow = {
  name: 'Auth',
  description: 'OAuth client-credentials tokens for the FP tenant and for Cybrilla POA.',
  resources: [],
  endpoints: [poaToken, poaTokenRta, tenantToken],
};
