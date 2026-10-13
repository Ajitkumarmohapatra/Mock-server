import { randomBytes } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { endpoints, resourceTypes } from './catalogue/index.ts';
import type { Source } from './catalogue/types.ts';
import { rulesFor } from './engine/rules.ts';
import { getObject, saveObject, type PartnerObject } from './engine/store.ts';
import { istTimestampCompact } from './engine/time.ts';
import { coreServerUrl, isLocalUrl } from './net.ts';

export const webhookTarget = `${coreServerUrl}/api/v1/fp/webhook/events`;

export interface WebhookType {
  type: string;
  objectType: string;
  label: string;
  source: Source[];
}

const PROD: Source[] = ['prod'];
const DOCS: Source[] = ['docs'];

const OBJECT_NAMES: Record<string, string> = {
  kyc_request: 'KYC request',
  kyc_form: 'KYC form',
  mandate: 'AutoPay mandate',
  payment: 'Payment',
  mf_purchase: 'Lumpsum / SIP instalment order',
  mf_purchase_plan: 'SIP plan',
  mf_redemption: 'Withdrawal (redemption)',
  pre_verification: 'Pre-verification',
};

function events(objectType: string, prefix: string, prod: string[], docs: string[] = []): WebhookType[] {
  const label = (name: string) => `${OBJECT_NAMES[objectType] ?? objectType}: ${name.replace(/_/g, ' ')} (${prefix}.${name})`;
  return [
    ...prod.map((name) => ({ type: `${prefix}.${name}`, objectType, label: label(name), source: PROD })),
    ...docs.map((name) => ({ type: `${prefix}.${name}`, objectType, label: label(name), source: DOCS })),
  ];
}

/** Event types FP sends for objects core-server handles. prod = seen in fp_webhook_events. */
export const webhookTypes: WebhookType[] = [
  ...events('kyc_request', 'kyc_request', ['esign_required', 'submitted', 'successful', 'rejected', 'expired']),
  ...events('kyc_form', 'kyc_form', [], ['under_review', 'created', 'awaiting_esign', 'awaiting_submission', 'submitted', 'failed', 'expired', 'updated']),
  ...events('mandate', 'mandate', ['created', 'approved', 'rejected', 'cancelled'], ['received', 'submitted']),
  ...events('payment', 'payment', ['pending', 'success', 'failed', 'updated'], ['initiated', 'approved', 'submitted', 'rejected']),
  ...events('mf_purchase', 'mf_purchase', ['created', 'confirmed', 'submitted', 'successful', 'failed'], ['cancelled', 'reversed', 'review_completed']),
  ...events('mf_purchase_plan', 'mf_purchase_plan', ['created', 'activated', 'cancelled', 'failed'], ['completed']),
  ...events('mf_redemption', 'mf_redemption', ['created', 'confirmed', 'submitted', 'successful', 'failed'], ['cancelled', 'reversed']),
  ...events('pre_verification', 'pre_verification', [], ['accepted', 'completed']).map((item) => ({
    ...item,
    label: `${item.label}: core-server has no handler, stores it as failed`,
  })),
];

export interface Delivery {
  id: number;
  at: string;
  type: string;
  eventId: string;
  status: number;
  ok: boolean;
  responseBody: unknown;
  error: string | null;
  payload: unknown;
  auto: boolean;
}

const deliveries: Delivery[] = [];
let nextDeliveryId = 1;

export function getDeliveries(): Delivery[] {
  return [...deliveries].reverse();
}

const BASE62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function eventId(): string {
  return `evt_${Array.from(randomBytes(27), (byte) => BASE62[byte % BASE62.length]).join('')}`;
}

/** The object as FP would embed it: what the mock remembers, else the sample with that id. */
export function currentObject(objectType: string, id: string): PartnerObject {
  const stored = getObject(objectType, id);
  if (stored) return structuredClone(stored);
  const sample = resourceTypes.get(objectType)?.sample ?? {};
  return { ...structuredClone(sample), id: typeof sample.id === 'number' ? Number(id) : id };
}

export function buildEvent(type: string, object: PartnerObject, previousAttributes: unknown = null) {
  return { id: eventId(), object: 'event', type, data: { object, previous_attributes: previousAttributes }, time: istTimestampCompact() };
}

/**
 * Makes core-server's next GET of this object return the stored object as-is, whatever preset is
 * active, by pinning every GET endpoint of that type to a "follow the store" response.
 */
export function followStore(objectType: string, id: string): void {
  for (const endpoint of endpoints) {
    if (endpoint.resource?.type !== objectType || endpoint.resource.op !== 'get') continue;
    rulesFor(endpoint).pins[id] = { custom: { status: 200, headers: {}, bodyText: JSON.stringify({ '...': '{{res}}' }) } };
  }
}

/** Store a changed partner object and make GETs return it. */
export function applyObject(objectType: string, object: PartnerObject): PartnerObject {
  const saved = saveObject(objectType, object);
  followStore(objectType, String(saved.id));
  return saved;
}

export async function deliver(payload: { id?: string; type?: string }, auto = false): Promise<Delivery> {
  const delivery: Delivery = {
    id: nextDeliveryId++,
    at: new Date().toISOString(),
    type: String(payload.type ?? ''),
    eventId: String(payload.id ?? ''),
    status: 0,
    ok: false,
    responseBody: null,
    error: null,
    payload,
    auto,
  };
  deliveries.push(delivery);
  if (deliveries.length > 200) deliveries.splice(0, deliveries.length - 200);

  if (!isLocalUrl(webhookTarget)) {
    delivery.error = `Refusing to send to ${webhookTarget}: webhooks only go to a local core-server.`;
    return delivery;
  }
  try {
    const response = await fetch(webhookTarget, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/plain, */*', 'user-agent': 'axios/1.18.1' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    delivery.status = response.status;
    delivery.ok = response.ok;
    const text = await response.text();
    try {
      delivery.responseBody = JSON.parse(text);
    } catch {
      delivery.responseBody = text;
    }
  } catch (error) {
    delivery.error = `core-server not reachable at ${webhookTarget}: ${(error as Error).message}`;
  }
  return delivery;
}

/** Fire-and-forget delivery after a delay, used by hosted-page outcomes. */
export function deliverLater(type: string, objectType: string, id: string, delayMs: number, change: PartnerObject = {}): void {
  setTimeout(() => {
    const current = currentObject(objectType, id);
    const object = applyObject(objectType, { ...current, ...change, id: current.id });
    void deliver(buildEvent(type, object), true);
  }, delayMs);
}

export const webhookRouter = express.Router();
webhookRouter.use(express.json({ limit: '4mb' }));

webhookRouter.get('/catalogue', (_req: Request, res: Response) => {
  res.json(webhookTypes);
});

webhookRouter.post('/preview', (req: Request, res: Response) => {
  const type = webhookTypes.find((item) => item.type === req.body?.type);
  if (!type) {
    res.status(400).json({ error: `Unknown webhook type ${req.body?.type}` });
    return;
  }
  const resourceId = String(req.body?.resourceId ?? '').trim() || String(resourceTypes.get(type.objectType)?.sample.id ?? '');
  res.json({ payload: buildEvent(type.type, currentObject(type.objectType, resourceId)), target: webhookTarget });
});

/**
 * Body: { payload, applyToObject? }. With applyToObject (default true) the embedded object is stored and
 * core-server's follow-up GET returns it, so the webhook and the GET agree.
 */
webhookRouter.post('/send', async (req: Request, res: Response) => {
  const payload = req.body?.payload;
  if (!payload || typeof payload !== 'object' || typeof payload.type !== 'string') {
    res.status(400).json({ error: 'payload must be a JSON event object with a "type".' });
    return;
  }
  const object = payload.data?.object;
  const type = webhookTypes.find((item) => item.type === payload.type);
  if (req.body?.applyToObject !== false && type && object && typeof object === 'object' && object.id !== undefined) {
    applyObject(type.objectType, object);
  }
  res.json(await deliver(payload));
});

webhookRouter.get('/deliveries', (_req: Request, res: Response) => {
  res.json(getDeliveries());
});
