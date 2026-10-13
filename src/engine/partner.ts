import { randomBytes } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { endpoints, resourceTypes } from '../catalogue/index.ts';
import type { Endpoint, ResourceType } from '../catalogue/types.ts';
import { addLog } from '../log.ts';
import { publicUrl } from '../net.ts';
import { render, type Context } from './template.ts';
import { pickResponse, rulesFor } from './rules.ts';
import { getObject, listObjects, newStringId, nextInteger, saveObject, setMeta, type PartnerObject } from './store.ts';
import { istTimestamp, istTimestampCompact, istTimestampMillis } from './time.ts';

/** Things QA should notice on the dashboard header. */
export const partnerStatus = {
  lastCallAt: null as string | null,
  issuedTokens: new Set<string>(),
  foreignTokenSeenAt: null as string | null,
  unmatched: [] as Array<{ at: string; method: string; path: string }>,
};

const compiled = endpoints
  .map((endpoint) => ({
    endpoint,
    pattern: new RegExp(`^${endpoint.path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}/?$`),
    params: (endpoint.path.match(/:\w+/g) ?? []).length,
  }))
  // literal routes (e.g. /v2/auth/cybrillapoa/token) win over parameterised ones
  .sort((a, b) => a.params - b.params);

/**
 * `proxiedHost` is set when core-server reached the mock through HTTPS_PROXY (absolute-form request,
 * e.g. `POST https://in.decentro.tech/...`). Such requests only match endpoints declared for that host;
 * endpoints without a host (FP, reached directly via FP_BASE_URL) only match direct requests.
 */
export function matchEndpoint(
  method: string,
  path: string,
  proxiedHost: string | null = null,
): { endpoint: Endpoint; params: Record<string, string> } | null {
  for (const { endpoint, pattern } of compiled) {
    if (endpoint.method !== method) continue;
    if ((endpoint.host ?? null) !== proxiedHost) continue;
    const match = pattern.exec(path);
    if (match) return { endpoint, params: { ...(match.groups ?? {}) } };
  }
  return null;
}

/** Timestamps keep the format of the sample field they replace. */
function nowLike(sample: unknown): string {
  if (typeof sample === 'string' && /\.\d{3}\+0530$/.test(sample)) return istTimestampMillis();
  if (typeof sample === 'string' && /\+0530$/.test(sample)) return istTimestampCompact();
  return istTimestamp();
}

function coerceLike(sample: unknown, value: unknown): unknown {
  if (typeof sample === 'number' && typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return value;
}

/** Copies request fields the partner object also has; nested objects are merged one level deep. */
function applyRequest(target: PartnerObject, request: Record<string, unknown>, sample: PartnerObject): void {
  for (const [key, value] of Object.entries(request)) {
    if (key === 'id' || !(key in sample)) continue;
    const current = target[key];
    if (current && typeof current === 'object' && !Array.isArray(current) && value && typeof value === 'object' && !Array.isArray(value)) {
      target[key] = { ...current, ...(value as PartnerObject) };
    } else {
      target[key] = coerceLike(sample[key], value);
    }
  }
}

function requestOnly(request: Record<string, unknown>, sample: PartnerObject): Record<string, unknown> {
  return Object.fromEntries(Object.entries(request).filter(([key]) => !(key in sample)));
}

function newObject(type: ResourceType, request: Record<string, unknown>): PartnerObject {
  const object = structuredClone(type.sample);
  applyRequest(object, request, type.sample);
  object.id = type.idPrefix !== undefined ? newStringId(type.idPrefix) : nextInteger();
  if (type.oldId) object.old_id = nextInteger();
  for (const key of ['created_at', 'updated_at']) {
    if (key in object) object[key] = nowLike(type.sample[key]);
  }
  return object;
}

function existingObject(type: ResourceType, id: string): PartnerObject {
  const stored = getObject(type.type, id);
  const fallbackId = typeof type.sample.id === 'number' ? Number(id) : id;
  return { ...structuredClone(type.sample), id: fallbackId, ...(stored ?? {}) };
}

/** Context for previewing a preset on the dashboard: a stored object if given, else the sample. */
export function previewContext(endpoint: Endpoint, resourceId: string | null): Context {
  const type = endpoint.resource ? resourceTypes.get(endpoint.resource.type) : undefined;
  let object: PartnerObject = {};
  let list: PartnerObject[] = [];
  if (type) {
    if (endpoint.resource?.op === 'list') list = listObjects(type.type);
    else object = resourceId ? existingObject(type, resourceId) : structuredClone(type.sample);
  }
  return { req: {}, query: {}, params: {}, res: object, list, id: object.id ?? null, mock: publicUrl };
}

/**
 * FP accepts either id form for a referenced object: core-server sometimes filters by
 * `mf_investment_account=<integer old_id>` while purchases store the `mfia_...` id.
 */
function withIdAliases(values: string[]): string[] {
  const aliases = new Set(values);
  for (const value of values) {
    if (!/^\d+$/.test(value)) continue;
    for (const type of resourceTypes.keys()) {
      for (const object of listObjects(type)) {
        if (String(object.old_id) === value) aliases.add(String(object.id));
      }
    }
  }
  return [...aliases];
}

/** Query (or path) param -> stored field. Comma lists match any value; array fields match any element. */
function matchesFilters(object: PartnerObject, input: Record<string, string>, filters: Record<string, string>): boolean {
  return Object.entries(filters).every(([param, field]) => {
    const wanted = input[param];
    if (wanted === undefined || wanted === '') return true;
    const values = withIdAliases(wanted.split(',').map((value) => value.trim()));
    const actual = object[field];
    return Array.isArray(actual) ? actual.some((item) => values.includes(String(item))) : values.includes(String(actual));
  });
}

function requestBody(req: Request): Record<string, unknown> {
  if (Buffer.isBuffer(req.body)) {
    const text = req.body.toString('latin1');
    const filename = /filename="([^"]*)"/.exec(text)?.[1] ?? null;
    return { multipart: true, has_file: /name="file"/.test(text), filename, bytes: req.body.length };
  }
  return req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
}

function bearer(req: Request): string | null {
  const value = req.get('authorization') ?? '';
  return value.toLowerCase().startsWith('bearer ') ? value.slice(7).trim() : null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function handle(req: Request, res: Response): Promise<void> {
  const started = Date.now();
  const path = req.path;
  const proxiedHost = /^https?:\/\//i.test(req.originalUrl) ? new URL(req.originalUrl).host.toLowerCase() : null;
  const match = matchEndpoint(req.method, path, proxiedHost);
  const body = requestBody(req);
  const query = Object.fromEntries(Object.entries(req.query).map(([key, value]) => [key, String(value)]));
  partnerStatus.lastCallAt = new Date().toISOString();

  if (!match) {
    const payload = {
      error: {
        status: 501,
        code: 'mock_route_not_found',
        message: `The partner mock has no route for ${req.method} ${proxiedHost ?? ''}${path}. Nothing was forwarded to a real partner.`,
        errors: null,
      },
    };
    partnerStatus.unmatched = [{ at: partnerStatus.lastCallAt, method: req.method, path: `${proxiedHost ?? ''}${path}` }, ...partnerStatus.unmatched].slice(0, 20);
    res.status(501).json(payload);
    addLog({ method: req.method, path: req.originalUrl, status: 501, durationMs: Date.now() - started, scenario: 'unmatched', request: body, response: payload, note: 'No mock route' });
    return;
  }

  const { endpoint, params } = match;
  const token = bearer(req);
  // Tokens from an earlier run of the mock stay cached in core-server's fp_tokens; they carry ".mock-".
  const ownToken = token !== null && (partnerStatus.issuedTokens.has(token) || token.includes('.mock-'));
  if (token && !ownToken) partnerStatus.foreignTokenSeenAt = partnerStatus.lastCallAt;

  const link = endpoint.resource;
  const type = link ? resourceTypes.get(link.type) : undefined;
  let object: PartnerObject | null = null;
  let list: PartnerObject[] = [];
  let resourceId: string | null = null;

  if (link && type) {
    if (link.op === 'create') {
      object = newObject(type, body);
    } else if (link.op === 'list') {
      list = listObjects(type.type).filter((item) => matchesFilters(item, { ...params, ...query }, link.filters ?? {}));
    } else {
      const key = link.idKey ?? 'id';
      const id = link.idFrom === 'body' ? body[key] : link.idFrom === 'query' ? query[key] : params[key];
      if (id !== undefined && id !== null && id !== '') {
        object = existingObject(type, String(id));
        if (link.op === 'update' || link.op === 'action') applyRequest(object, body, type.sample);
      }
    }
    resourceId = object ? String(object.id) : null;
  }

  const rules = rulesFor(endpoint);
  const picked = pickResponse(endpoint, resourceId);
  const ctx: Context = { req: body, query, params, res: object ?? {}, list, id: resourceId, mock: publicUrl };

  let rendered: unknown;
  try {
    rendered = render(picked.body, ctx);
  } catch (error) {
    rendered = { error: { status: 500, code: 'mock_template_error', message: String(error), errors: null } };
  }

  const ok = picked.status >= 200 && picked.status < 300;
  if (ok && link && type && object && link.op !== 'list') {
    const isObject = link.storeResponse !== false && rendered && typeof rendered === 'object' && !Array.isArray(rendered);
    const saved = saveObject(type.type, { ...object, ...(isObject ? (rendered as PartnerObject) : {}), id: object.id });
    const extras = requestOnly(body, type.sample);
    if (Object.keys(extras).length > 0) setMeta(type.type, saved.id, extras);
    object = saved;
  }
  if (ok && endpoint.id.startsWith('auth.') && rendered && typeof rendered === 'object') {
    const issued = (rendered as Record<string, unknown>).access_token;
    if (typeof issued === 'string') partnerStatus.issuedTokens.add(issued);
  }
  if (ok && endpoint.afterSuccess) {
    endpoint.afterSuccess({ request: body, query, params, response: rendered, object });
  }

  const log = (status: number, response: unknown, note?: string) =>
    addLog({
      method: req.method,
      path: req.originalUrl,
      status,
      durationMs: Date.now() - started,
      scenario: endpoint.id,
      request: body,
      response,
      note: [picked.presetId ?? 'custom', picked.via, picked.edited ? 'edited' : '', resourceId ?? '', note ?? ''].filter(Boolean).join(' · '),
    });

  if (rules.delayMs > 0) await sleep(rules.delayMs);

  if (rules.network === 'drop') {
    log(0, null, 'connection dropped');
    req.socket.destroy();
    return;
  }
  if (rules.network === 'timeout') {
    log(0, null, 'no response (timeout)');
    setTimeout(() => req.socket.destroy(), 35_000);
    return;
  }

  const headers = { 'x-mock-request-id': randomBytes(8).toString('hex'), ...picked.headers };
  res.status(picked.status).set(headers);
  if (rendered === undefined || rendered === null || rendered === '') res.end();
  else res.json(rendered);
  log(picked.status, rendered);
}

export const partnerRouter = express.Router();
partnerRouter.use(express.json({ limit: '16mb', type: ['application/json', 'application/*+json'] }));
partnerRouter.use(express.urlencoded({ extended: true, limit: '16mb' }));
partnerRouter.use(express.raw({ type: 'multipart/form-data', limit: '16mb' }));
partnerRouter.all(/.*/, (req, res) => {
  handle(req, res).catch((error: unknown) => {
    res.status(500).json({ error: { status: 500, code: 'mock_internal_error', message: String(error), errors: null } });
  });
});
