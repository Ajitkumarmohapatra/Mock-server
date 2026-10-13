import express, { type Request, type Response } from 'express';
import { endpoints, findEndpoint, flows } from './catalogue/index.ts';
import type { Endpoint } from './catalogue/types.ts';
import { partnerStatus, previewContext } from './engine/partner.ts';
import { materialize, resetRules, rulesFor, type Choice, type CustomResponse, type NetworkMode } from './engine/rules.ts';
import { allObjects, deleteObject, resetStore, saveObject } from './engine/store.ts';
import { render } from './engine/template.ts';
import { clearLogs, getLogs } from './log.ts';
import { coreServerUrl, port, publicUrl } from './net.ts';
import { resetPageSettings } from './pages/hosted.ts';
import { runPreflight } from './preflight.ts';

export const controlRouter = express.Router();
controlRouter.use(express.json({ limit: '4mb' }));

class BadInput extends Error {}

function endpointOr404(req: Request): Endpoint {
  const endpoint = findEndpoint(String(req.params.id));
  if (!endpoint) throw new BadInput(`Unknown endpoint ${req.params.id}`);
  return endpoint;
}

function validCustom(value: unknown): CustomResponse {
  const input = (value ?? {}) as Partial<CustomResponse>;
  const status = Number(input.status);
  if (!Number.isInteger(status) || status < 100 || status > 599) throw new BadInput('Status must be a number between 100 and 599.');
  const headers = input.headers ?? {};
  if (typeof headers !== 'object' || Array.isArray(headers)) throw new BadInput('Headers must be a JSON object.');
  const bodyText = typeof input.bodyText === 'string' ? input.bodyText : '';
  if (bodyText.trim() !== '') {
    try {
      JSON.parse(bodyText);
    } catch (error) {
      throw new BadInput(`Body is not valid JSON: ${(error as Error).message}`);
    }
  }
  return { status, headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, String(v)])), bodyText };
}

function validChoice(endpoint: Endpoint, value: unknown): Choice {
  const input = (value ?? {}) as { presetId?: string; custom?: unknown };
  if (input.custom) return { custom: validCustom(input.custom) };
  if (!input.presetId || !endpoint.presets.some((preset) => preset.id === input.presetId)) {
    throw new BadInput(`Unknown preset ${input.presetId} for ${endpoint.id}.`);
  }
  return { presetId: input.presetId };
}

/** True when QA (or a hosted page) changed anything about this endpoint's answers. */
function isChanged(endpoint: Endpoint): boolean {
  const rules = rulesFor(endpoint);
  return (
    'custom' in rules.active ||
    rules.active.presetId !== endpoint.defaultPreset ||
    Object.keys(rules.presetEdits).length > 0 ||
    rules.delayMs > 0 ||
    rules.network !== 'none' ||
    rules.once.length > 0 ||
    rules.sequence !== null ||
    Object.keys(rules.pins).length > 0
  );
}

function endpointSummary(endpoint: Endpoint) {
  const rules = rulesFor(endpoint);
  return {
    id: endpoint.id,
    flow: endpoint.flow,
    partner: endpoint.partner,
    method: endpoint.method,
    path: endpoint.path,
    title: endpoint.title,
    active: rules.active,
    defaultPreset: endpoint.defaultPreset,
    presetCount: endpoint.presets.length,
    calls: rules.calls,
    changed: isChanged(endpoint),
  };
}

function endpointDetail(endpoint: Endpoint) {
  const rules = rulesFor(endpoint);
  const { afterSuccess: _ignored, ...plain } = endpoint;
  return {
    ...plain,
    presets: endpoint.presets.map((preset) => {
      const effective = materialize(endpoint, { presetId: preset.id });
      return {
        ...preset,
        edited: Boolean(rules.presetEdits[preset.id]),
        effective: {
          status: effective.status,
          headers: effective.headers,
          bodyText: effective.body === undefined ? '' : JSON.stringify(effective.body, null, 2),
        },
      };
    }),
    rules,
    changed: isChanged(endpoint),
  };
}

function handler(fn: (req: Request, res: Response) => unknown) {
  return (req: Request, res: Response) => {
    try {
      const result = fn(req, res);
      if (!res.headersSent) res.json(result ?? { ok: true });
    } catch (error) {
      res.status(error instanceof BadInput ? 400 : 500).json({ error: (error as Error).message });
    }
  };
}

controlRouter.get(
  '/status',
  handler(() => ({
    port,
    publicUrl,
    coreServerUrl,
    preflight: runPreflight(),
    lastCallAt: partnerStatus.lastCallAt,
    foreignTokenSeenAt: partnerStatus.foreignTokenSeenAt,
    unmatched: partnerStatus.unmatched,
    endpointCount: endpoints.length,
    presetCount: endpoints.reduce((sum, endpoint) => sum + endpoint.presets.length, 0),
  })),
);

controlRouter.get(
  '/catalogue',
  handler(() => flows.map((flow) => ({ name: flow.name, description: flow.description, endpoints: flow.endpoints.map(endpointSummary) }))),
);

controlRouter.get('/endpoints/:id', handler((req) => endpointDetail(endpointOr404(req))));

controlRouter.post(
  '/endpoints/:id/active',
  handler((req) => {
    const endpoint = endpointOr404(req);
    rulesFor(endpoint).active = validChoice(endpoint, req.body);
    return endpointDetail(endpoint);
  }),
);

controlRouter.post(
  '/endpoints/:id/preset-edit',
  handler((req) => {
    const endpoint = endpointOr404(req);
    const presetId = String(req.body?.presetId);
    if (!endpoint.presets.some((preset) => preset.id === presetId)) throw new BadInput(`Unknown preset ${presetId}.`);
    rulesFor(endpoint).presetEdits[presetId] = validCustom(req.body);
    return endpointDetail(endpoint);
  }),
);

controlRouter.post(
  '/endpoints/:id/preset-restore',
  handler((req) => {
    const endpoint = endpointOr404(req);
    delete rulesFor(endpoint).presetEdits[String(req.body?.presetId)];
    return endpointDetail(endpoint);
  }),
);

controlRouter.post(
  '/endpoints/:id/once',
  handler((req) => {
    const endpoint = endpointOr404(req);
    const resourceId = req.body?.resourceId ? String(req.body.resourceId) : undefined;
    rulesFor(endpoint).once.push({ choice: validChoice(endpoint, req.body?.choice), resourceId });
    return endpointDetail(endpoint);
  }),
);

controlRouter.post(
  '/endpoints/:id/once/clear',
  handler((req) => {
    const endpoint = endpointOr404(req);
    rulesFor(endpoint).once = [];
    return endpointDetail(endpoint);
  }),
);

controlRouter.post(
  '/endpoints/:id/sequence',
  handler((req) => {
    const endpoint = endpointOr404(req);
    const rules = rulesFor(endpoint);
    const steps = Array.isArray(req.body?.steps) ? req.body.steps : [];
    rules.sequence = steps.length === 0 ? null : { steps: steps.map((step: unknown) => validChoice(endpoint, step)), perResource: req.body?.perResource !== false };
    rules.sequenceCounters = {};
    return endpointDetail(endpoint);
  }),
);

controlRouter.post(
  '/endpoints/:id/pin',
  handler((req) => {
    const endpoint = endpointOr404(req);
    const resourceId = String(req.body?.resourceId ?? '').trim();
    if (!resourceId) throw new BadInput('resourceId is required.');
    const rules = rulesFor(endpoint);
    if (req.body?.choice) rules.pins[resourceId] = validChoice(endpoint, req.body.choice);
    else delete rules.pins[resourceId];
    return endpointDetail(endpoint);
  }),
);

controlRouter.post(
  '/endpoints/:id/settings',
  handler((req) => {
    const endpoint = endpointOr404(req);
    const rules = rulesFor(endpoint);
    const delayMs = Number(req.body?.delayMs ?? rules.delayMs);
    if (!Number.isFinite(delayMs) || delayMs < 0 || delayMs > 120_000) throw new BadInput('Delay must be 0 to 120000 ms.');
    const network = String(req.body?.network ?? rules.network) as NetworkMode;
    if (!['none', 'timeout', 'drop', 'rate_limit'].includes(network)) throw new BadInput('Unknown network mode.');
    rules.delayMs = delayMs;
    rules.network = network;
    rules.rateLimitEvery = Math.max(1, Number(req.body?.rateLimitEvery ?? rules.rateLimitEvery) || 1);
    return endpointDetail(endpoint);
  }),
);

controlRouter.post(
  '/endpoints/:id/reset',
  handler((req) => {
    const endpoint = endpointOr404(req);
    resetRules(endpoint);
    return endpointDetail(endpoint);
  }),
);

controlRouter.post(
  '/endpoints/:id/preview',
  handler((req) => {
    const endpoint = endpointOr404(req);
    const choice = validChoice(endpoint, req.body?.choice);
    const resolved = materialize(endpoint, choice);
    const resourceId = req.body?.resourceId ? String(req.body.resourceId) : null;
    return { status: resolved.status, headers: resolved.headers, body: render(resolved.body, previewContext(endpoint, resourceId)) ?? null };
  }),
);

controlRouter.get('/resources', handler(() => allObjects()));

controlRouter.post(
  '/resources/:type/:id',
  handler((req) => {
    const patch = req.body;
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new BadInput('Send a JSON object to merge into the stored partner object.');
    const id = /^\d+$/.test(String(req.params.id)) && typeof patch.id !== 'string' ? Number(req.params.id) : String(req.params.id);
    return saveObject(String(req.params.type), { ...patch, id });
  }),
);

controlRouter.post(
  '/resources/:type/:id/delete',
  handler((req) => {
    deleteObject(String(req.params.type), String(req.params.id));
  }),
);

controlRouter.get('/logs', handler((req) => getLogs(Number(req.query.since ?? 0))));
controlRouter.post('/logs/clear', handler(() => clearLogs()));

controlRouter.post(
  '/reset-all',
  handler(() => {
    resetRules();
    resetStore();
    resetPageSettings();
    clearLogs();
    partnerStatus.unmatched = [];
    partnerStatus.foreignTokenSeenAt = null;
  }),
);
