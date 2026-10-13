import { randomBytes, randomUUID } from 'node:crypto';
import { istDate, istTimestamp, istTimestampCompact, istTimestampMillis } from './time.ts';

export type Context = Record<string, unknown>;

const BASE62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

const helpers: Record<string, () => unknown> = {
  now: () => istTimestamp(),
  now_compact: () => istTimestampCompact(),
  now_millis: () => istTimestampMillis(),
  today: () => istDate(0),
  tomorrow: () => istDate(1),
  yesterday: () => istDate(-1),
  in_7_days: () => istDate(7),
  in_30_years: () => istDate(365 * 30),
  hex32: () => randomBytes(16).toString('hex'),
  uuid: () => randomUUID(),
  request_id: () => randomBytes(16).toString('hex'),
  evt_id: () => `evt_${Array.from(randomBytes(27), (b) => BASE62[b % BASE62.length]).join('')}`,
};

export const helperNames = Object.keys(helpers);

const WHOLE = /^\{\{\s*([\w.]+)\s*\}\}$/;
const INLINE = /\{\{\s*([\w.]+)\s*\}\}/g;

export function resolvePath(path: string, ctx: Context): unknown {
  const [head, ...rest] = path.split('.');
  if (rest.length === 0 && head in helpers && !(head in ctx)) return helpers[head]();
  let value: unknown = ctx[head];
  for (const key of rest) {
    if (value === null || typeof value !== 'object') return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/**
 * Render a JSON template.
 * - `"{{path}}"` alone keeps the value's type (number, object, null...).
 * - `"text {{path}}"` interpolates as text.
 * - `{"...": "{{res}}", "state": "failed"}` spreads an object, then overrides keys.
 * - `{"$each": "{{res.bank_accounts}}", "as": {...}}` maps an array; `{{item}}` is the element.
 */
export function render(template: unknown, ctx: Context): unknown {
  if (template && typeof template === 'object' && !Array.isArray(template) && '$each' in template) {
    const { $each, as } = template as { $each: unknown; as: unknown };
    const source = render($each, ctx);
    if (!Array.isArray(source)) return source ?? null;
    return source.map((item, index) => render(as, { ...ctx, item, index }));
  }
  if (typeof template === 'string') {
    const whole = WHOLE.exec(template);
    if (whole) {
      const value = resolvePath(whole[1], ctx);
      return value === undefined ? null : structuredClone(value);
    }
    return template.replace(INLINE, (_, path: string) => {
      const value = resolvePath(path, ctx);
      return value === undefined || value === null ? '' : String(value);
    });
  }
  if (Array.isArray(template)) return template.map((item) => render(item, ctx));
  if (template && typeof template === 'object') {
    const out: Record<string, unknown> = {};
    const source = template as Record<string, unknown>;
    if ('...' in source) {
      const spread = render(source['...'], ctx);
      if (spread && typeof spread === 'object' && !Array.isArray(spread)) Object.assign(out, spread);
    }
    for (const [key, value] of Object.entries(source)) {
      if (key !== '...') out[key] = render(value, ctx);
    }
    return out;
  }
  return template;
}
