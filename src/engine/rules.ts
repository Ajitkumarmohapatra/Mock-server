import type { Endpoint, Preset } from '../catalogue/types.ts';

/** A response written by QA instead of a preset. `bodyText` is JSON, placeholders allowed. */
export interface CustomResponse {
  status: number;
  headers: Record<string, string>;
  bodyText: string;
}

export type Choice = { presetId: string } | { custom: CustomResponse };

export type NetworkMode = 'none' | 'timeout' | 'drop' | 'rate_limit';

export interface EndpointRules {
  active: Choice;
  /** QA edits of individual presets; "Restore original" deletes the entry. */
  presetEdits: Record<string, CustomResponse>;
  delayMs: number;
  network: NetworkMode;
  /** With network = rate_limit, every Nth call gets a 429 (1 = every call). */
  rateLimitEvery: number;
  once: Array<{ choice: Choice; resourceId?: string }>;
  sequence: { steps: Choice[]; perResource: boolean } | null;
  pins: Record<string, Choice>;
  calls: number;
  sequenceCounters: Record<string, number>;
}

export interface ResolvedResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
  presetId: string | null;
  via: 'pin' | 'once' | 'sequence' | 'active' | 'rate_limit';
  /** True when the body came from QA text, not a catalogue preset. */
  edited: boolean;
}

const rules = new Map<string, EndpointRules>();

function freshRules(endpoint: Endpoint): EndpointRules {
  return {
    active: { presetId: endpoint.defaultPreset },
    presetEdits: {},
    delayMs: 0,
    network: 'none',
    rateLimitEvery: 1,
    once: [],
    sequence: null,
    pins: {},
    calls: 0,
    sequenceCounters: {},
  };
}

export function rulesFor(endpoint: Endpoint): EndpointRules {
  let found = rules.get(endpoint.id);
  if (!found) {
    found = freshRules(endpoint);
    rules.set(endpoint.id, found);
  }
  return found;
}

export function resetRules(endpoint?: Endpoint): void {
  if (endpoint) rules.delete(endpoint.id);
  else rules.clear();
}

export function findPreset(endpoint: Endpoint, presetId: string): Preset | undefined {
  return endpoint.presets.find((preset) => preset.id === presetId);
}

function parseBody(text: string): unknown {
  if (text.trim() === '') return undefined;
  return JSON.parse(text);
}

/** Turns a choice into status/headers/body template, applying QA edits of presets. */
export function materialize(endpoint: Endpoint, choice: Choice): Omit<ResolvedResponse, 'via'> {
  if ('custom' in choice) {
    return {
      status: choice.custom.status,
      headers: choice.custom.headers,
      body: parseBody(choice.custom.bodyText),
      presetId: null,
      edited: true,
    };
  }
  const edit = rulesFor(endpoint).presetEdits[choice.presetId];
  if (edit) {
    return { status: edit.status, headers: edit.headers, body: parseBody(edit.bodyText), presetId: choice.presetId, edited: true };
  }
  const preset = findPreset(endpoint, choice.presetId) ?? findPreset(endpoint, endpoint.defaultPreset)!;
  return { status: preset.status, headers: preset.headers ?? {}, body: preset.body, presetId: preset.id, edited: false };
}

const RATE_LIMIT_FALLBACK = {
  status: 429,
  headers: { 'retry-after': '1', 'x-ratelimit-remaining-second': '0' },
  body: { message: 'API rate limit exceeded', request_id: '{{request_id}}' },
};

/** Picks the response for one call. Order: rate limit, pin, once, sequence, active. */
export function pickResponse(endpoint: Endpoint, resourceId: string | null): ResolvedResponse {
  const current = rulesFor(endpoint);
  current.calls += 1;

  if (current.network === 'rate_limit' && current.calls % Math.max(1, current.rateLimitEvery) === 0) {
    const preset = endpoint.presets.find((item) => item.status === 429);
    return preset
      ? { ...materialize(endpoint, { presetId: preset.id }), via: 'rate_limit' }
      : { ...RATE_LIMIT_FALLBACK, presetId: null, edited: false, via: 'rate_limit' };
  }

  if (resourceId && current.pins[resourceId]) {
    return { ...materialize(endpoint, current.pins[resourceId]), via: 'pin' };
  }

  const onceIndex = current.once.findIndex((item) => !item.resourceId || item.resourceId === resourceId);
  if (onceIndex >= 0) {
    const [item] = current.once.splice(onceIndex, 1);
    return { ...materialize(endpoint, item.choice), via: 'once' };
  }

  if (current.sequence && current.sequence.steps.length > 0) {
    const key = current.sequence.perResource ? (resourceId ?? '*') : '*';
    const step = current.sequenceCounters[key] ?? 0;
    current.sequenceCounters[key] = step + 1;
    const steps = current.sequence.steps;
    return { ...materialize(endpoint, steps[Math.min(step, steps.length - 1)]), via: 'sequence' };
  }

  return { ...materialize(endpoint, current.active), via: 'active' };
}
