import type { Preset, Source } from './types.ts';

/**
 * Error bodies exactly as FP / Cybrilla send them. Three envelopes exist:
 * - v2 / OMS / PG:   {"error":{"status","code","message","errors"}}
 * - POA validation:  {"error":{"errors":[{field,message}],"message":"Validation failed. N error(s)","status":400}}
 * - gateway (Kong):  bare {"message":"API rate limit exceeded","request_id"} or "Gateway: URL not available"
 */

export function v2Error(id: string, label: string, status: number, message: string, source: Source[], extra: { code?: string | null; errors?: unknown } = {}): Preset {
  return {
    id,
    label,
    source,
    status,
    body: { error: { status, code: extra.code ?? null, message, errors: extra.errors ?? null } },
  };
}

export function poaValidation(id: string, label: string, errors: Array<{ field: string; message: string }>, source: Source[]): Preset {
  return {
    id,
    label,
    source,
    status: 400,
    body: { error: { errors, message: `Validation failed. ${errors.length} error(s)`, status: 400 } },
  };
}

export function poaError(id: string, label: string, status: number, message: string, source: Source[]): Preset {
  return { id, label, source, status, body: { error: { message, status } } };
}

const POA_RATE_HEADERS = {
  'x-ratelimit-limit-second': '5',
  'x-ratelimit-limit-minute': '300',
  'x-ratelimit-limit-hour': '18000',
  server: 'Cybrilla',
};

export const rateLimited: Preset = {
  id: 'rate_limited',
  label: '429 API rate limit exceeded (most common prod failure)',
  source: ['prod', 'sandbox'],
  status: 429,
  headers: { 'retry-after': '1', 'x-ratelimit-remaining-second': '0', ...POA_RATE_HEADERS },
  body: { message: 'API rate limit exceeded', request_id: '{{request_id}}' },
  note: 'Bare gateway body, no "error" wrapper. 95% of FP errors in the last 7 days of prod logs.',
};

export const jwtMissing: Preset = {
  id: 'unauthorized_no_jwt',
  label: '401 No JWT token found',
  source: ['sandbox'],
  status: 401,
  headers: { 'content-type': 'application/json;charset=ISO-8859-1' },
  body: { error: { code: null, errors: null, message: 'No JWT token found in request headers', status: 401 } },
};

export const jwtInvalid: Preset = {
  id: 'unauthorized_bad_jwt',
  label: '401 Invalid token signature',
  source: ['sandbox'],
  status: 401,
  headers: { 'content-type': 'application/json;charset=ISO-8859-1' },
  body: {
    error: {
      code: null,
      errors: null,
      message: 'Invalid token: An error occurred while attempting to decode the Jwt: Signed JWT rejected: Invalid signature',
      status: 401,
    },
  },
};

export const accessDenied: Preset = {
  id: 'forbidden',
  label: '403 Access has been denied',
  source: ['sandbox'],
  status: 403,
  body: { error: { code: null, errors: null, message: 'Access has been denied', status: 403 } },
};

export const gatewayNotFound: Preset = {
  id: 'gateway_url_not_available',
  label: '404 Gateway: URL not available',
  source: ['sandbox'],
  status: 404,
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: { error: { status: 404, code: null, message: 'Gateway: URL not available. Please contact administrator' } },
};

export const emptyNotFound: Preset = {
  id: 'not_found_empty',
  label: '404 with an empty body',
  source: ['sandbox'],
  status: 404,
  note: 'POA returns no body and no content-type for unknown ids.',
};

export const serverError = v2Error('server_error', '500 Internal Server Error', 500, 'Internal Server Error', ['docs', 'unverified']);
export const serviceUnavailable = v2Error('service_unavailable', '503 Service Unavailable', 503, 'Service Unavailable', ['docs', 'unverified']);
export const poaServerError = poaError('server_error', '500 internal server error', 500, 'internal server error', ['prod']);

export const malformedJson = poaError(
  'invalid_json_string',
  '400 Invalid JSON string',
  400,
  'Invalid JSON string, please check message structure for valid data types and syntax',
  ['sandbox'],
);

export const jsonParseError = poaError(
  'json_parse_error',
  '400 JSON parse error (wrong field type)',
  400,
  'JSON parse error, please check message structure for valid data types and syntax',
  ['sandbox'],
);

export const unrecognizedField = poaError('unrecognized_field', "400 Unrecognized field 'foo'", 400, "Unrecognized field 'foo'", ['sandbox']);

/** Failures every authenticated FP call can see. */
export const v2Failures: Preset[] = [rateLimited, jwtMissing, jwtInvalid, accessDenied, serverError, serviceUnavailable];

/** Failures every authenticated POA call can see. */
export const poaFailures: Preset[] = [rateLimited, jwtMissing, jwtInvalid, malformedJson, jsonParseError, unrecognizedField, poaServerError, serviceUnavailable];
