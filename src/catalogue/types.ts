/**
 * Evidence for a response preset.
 * prod     - seen in core-server-prod data (Metabase / CloudWatch)
 * sandbox  - seen on the FP sandbox (s.finprim.com)
 * docs     - documented by FP / Cybrilla, not observed
 * code     - only implied by core-server's handling
 * unverified - plausible, no evidence
 */
export type Source = 'prod' | 'sandbox' | 'docs' | 'code' | 'unverified';

export type Method = 'GET' | 'POST' | 'PATCH';

export interface Preset {
  id: string;
  label: string;
  source: Source[];
  status: number;
  /** JSON template. Strings may use {{placeholders}}; `"...": "{{res}}"` spreads the stored object. */
  body?: unknown;
  headers?: Record<string, string>;
  note?: string;
}

/** How an endpoint relates to a stored partner object. */
export interface ResourceLink {
  type: string;
  op: 'create' | 'get' | 'update' | 'list' | 'action';
  /** Where the object id comes from for get/update/action. */
  idFrom?: 'param' | 'body' | 'query';
  /** Field name holding the id (default `id`), e.g. `decentro_txn_id` in the query string. */
  idKey?: string;
  /** false when the response is an envelope, not the object itself (Decentro): keep the stored object as is. */
  storeResponse?: boolean;
  /** Query param -> stored field, for list filtering. Comma-separated values match any. */
  filters?: Record<string, string>;
}

export interface Endpoint {
  id: string;
  flow: string;
  /** 'FP', 'Cybrilla POA', 'Decentro', 'Razorpay', ... */
  partner: string;
  method: Method;
  /** Partner host for APIs reached through HTTPS_PROXY (hardcoded URLs in core-server), e.g. in.decentro.tech. */
  host?: string;
  path: string;
  title: string;
  caller: string;
  trigger: string;
  reads: string[];
  docs?: string;
  resource?: ResourceLink;
  defaultPreset: string;
  presets: Preset[];
  /** Partner-side bookkeeping after a successful response (e.g. link a payment to its orders). */
  afterSuccess?: (input: AfterSuccessInput) => void;
}

export interface AfterSuccessInput {
  request: Record<string, unknown>;
  query: Record<string, string>;
  params: Record<string, string>;
  response: unknown;
  object: Record<string, unknown> | null;
}

export interface ResourceType {
  type: string;
  /** Prefix for generated string ids, e.g. `mfp_`. Omit for integer ids. */
  idPrefix?: string;
  /** Generate an integer `old_id` on create. */
  oldId?: boolean;
  /** A full, realistic object (masked prod sample) used for fields the mock has not stored. */
  sample: Record<string, unknown>;
}

export interface Flow {
  name: string;
  description: string;
  resources: ResourceType[];
  endpoints: Endpoint[];
}
