import type { NextFunction, Request, Response } from 'express';
import { nestErrorBody } from './http.ts';

export type FaultMode = 'status' | 'timeout' | 'network' | 'delay';

export interface Fault {
  id: number;
  method: string;
  path: string;
  mode: FaultMode;
  status?: number;
  body?: unknown;
  delayMs?: number;
  once: boolean;
  hits: number;
  label?: string;
}

export type AuthFailure = 'off' | 'unauthorized' | 'session_expired';

export const faultSettings = {
  latencyMs: 0,
  authFailure: 'off' as AuthFailure,
  faults: [] as Fault[],
};

const SESSION_EXPIRED = { message: 'Session expired or invalidated', error: 'Unauthorized', statusCode: 401 };
const PUBLIC_ROUTE = /^\/api\/v1\/(auth\/otp\/(request|verify)|leads(\/install-referrer)?|referrals\/referrer|faqs)\/?$/;

let nextFaultId = 1;
const TIMEOUT_HOLD_MS = 35_000;

function patternToRegex(pattern: string): RegExp {
  const escaped = pattern.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped.replace(/\*/g, '.*').replace(/:[A-Za-z_]+/g, '[^/]+')}/?$`);
}

function matches(fault: Fault, req: Request, path: string): boolean {
  const methodOk = fault.method === '*' || fault.method.toUpperCase() === req.method;
  return methodOk && patternToRegex(fault.path).test(path);
}

export function addFault(input: Omit<Fault, 'id' | 'hits'>): Fault {
  const fault: Fault = { ...input, id: nextFaultId++, hits: 0 };
  faultSettings.faults.push(fault);
  return fault;
}

export function removeFault(id: number): void {
  faultSettings.faults = faultSettings.faults.filter((f) => f.id !== id);
}

export function resetFaults(): void {
  faultSettings.latencyMs = 0;
  faultSettings.authFailure = 'off';
  faultSettings.faults = [];
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function apply(fault: Fault, res: Response, next: NextFunction): void {
  res.locals.mockNote = `fault #${fault.id} (${fault.mode})`;
  if (fault.mode === 'network') {
    res.socket?.destroy();
    return;
  }
  if (fault.mode === 'timeout') {
    setTimeout(() => res.socket?.destroy(), TIMEOUT_HOLD_MS);
    return;
  }
  if (fault.mode === 'delay') {
    void wait(fault.delayMs ?? 3000).then(() => next());
    return;
  }
  const status = fault.status ?? 500;
  if (status === 429) res.setHeader('Retry-After', '30');
  res.status(status).json(fault.body ?? nestErrorBody(status));
}

export async function faultMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (faultSettings.latencyMs > 0) await wait(faultSettings.latencyMs);
  const path = req.originalUrl.split('?')[0];
  if (faultSettings.authFailure !== 'off' && req.headers.authorization && !PUBLIC_ROUTE.test(path)) {
    res.locals.mockNote = `auth failure: ${faultSettings.authFailure}`;
    res.status(401).json(faultSettings.authFailure === 'session_expired' ? SESSION_EXPIRED : nestErrorBody(401));
    return;
  }
  const fault = faultSettings.faults.find((f) => matches(f, req, path));
  if (!fault) return next();
  fault.hits += 1;
  if (fault.once) removeFault(fault.id);
  apply(fault, res, next);
}
