export interface LogEntry {
  id: number;
  at: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  scenario: string;
  request: unknown;
  response: unknown;
  note?: string;
}

const MAX_ENTRIES = 300;
const SECRET_KEY = /authorization|token|otp|password|secret|encrypted|signature/i;
const PERSONAL_KEY = /^pan$|pan_?number|account_?number|account_?holder_?name|^name$|^identity$|aadhaar|mobile|phone|email|dob|date_?of_?birth|upi_?id|vpa/i;

const entries: LogEntry[] = [];
let nextId = 1;

function maskValue(key: string, value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (SECRET_KEY.test(key)) return '***';
  if (PERSONAL_KEY.test(key) && (typeof value === 'string' || typeof value === 'number')) {
    const text = String(value);
    return text.length <= 4 ? '****' : `****${text.slice(-4)}`;
  }
  return mask(value, depth + 1);
}

export function mask(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (depth > 8) return '[nested]';
  if (Array.isArray(value)) {
    const items = value.slice(0, 50).map((item) => mask(item, depth + 1));
    return value.length > 50 ? [...items, `… ${value.length - 50} more`] : items;
  }
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, v]) => [key, maskValue(key, v, depth)]),
  );
}

export function addLog(entry: Omit<LogEntry, 'id' | 'at'>): void {
  entries.push({
    ...entry,
    id: nextId++,
    at: new Date().toISOString(),
    request: mask(entry.request),
    response: mask(entry.response),
  });
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
}

export function getLogs(sinceId = 0): LogEntry[] {
  return entries.filter((e) => e.id > sinceId);
}

export function clearLogs(): void {
  entries.length = 0;
}
