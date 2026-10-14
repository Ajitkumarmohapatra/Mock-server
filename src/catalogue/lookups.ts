import { v2Failures } from './common.ts';
import type { Endpoint, Flow } from './types.ts';

const FLOW = 'FP bank account lookup';
const DOCS = 'https://fintechprimitives.com/docs/api/';

const sample = {
  object: 'bank_account_lookup',
  id: 'bal_sample',
  status: 'success',
  source_ref_id: 'mock-source-ref',
  phone_number: '9876543210',
  consent: { collected_at: '2026-10-14T10:00:00', text: 'Test consent', mode: 'checkbox', ip_address: '127.0.0.1' },
  data: { account_holder_name: 'Test Investor', account_number: '50100012347264', ifsc_code: 'HDFC0000001', type: 'savings' },
};

const create: Endpoint = {
  id: 'fp.bank_account_lookups.create',
  flow: FLOW,
  partner: 'FP',
  method: 'POST',
  path: '/v2/bank_account_lookups',
  title: 'Create bank account lookup',
  caller: 'FpLookupService.createAndPoll (fp-lookup.service.ts)',
  trigger: 'UsersService.populateUserDetailsInBackground after bank lookup consent',
  reads: ['id', 'status', 'data.account_holder_name', 'data.account_number', 'data.ifsc_code', 'data.type'],
  docs: DOCS,
  resource: { type: 'bank_account_lookup', op: 'create' },
  defaultPreset: 'success',
  presets: [
    { id: 'success', label: '200 Bank account found', source: ['docs'], status: 200, body: '{{res}}' },
    { id: 'pending', label: '200 Lookup pending, core-server polls', source: ['docs', 'code'], status: 200, body: { '...': '{{res}}', status: 'pending', data: null } },
    { id: 'failed', label: '200 Lookup failed without bank data', source: ['docs', 'code'], status: 200, body: { '...': '{{res}}', status: 'failed', data: null } },
    ...v2Failures,
  ],
};

const get: Endpoint = {
  id: 'fp.bank_account_lookups.get',
  flow: FLOW,
  partner: 'FP',
  method: 'GET',
  path: '/v2/bank_account_lookups/:id',
  title: 'Poll bank account lookup',
  caller: 'FpLookupService.createAndPoll (fp-lookup.service.ts)',
  trigger: 'POST bank account lookup returns pending',
  reads: create.reads,
  docs: DOCS,
  resource: { type: 'bank_account_lookup', op: 'get' },
  defaultPreset: 'success',
  presets: [
    { id: 'success', label: '200 Bank account found', source: ['docs'], status: 200, body: { '...': '{{res}}', status: 'success', data: sample.data } },
    { id: 'pending', label: '200 Lookup still pending', source: ['docs', 'code'], status: 200, body: { '...': '{{res}}', status: 'pending', data: null } },
    { id: 'failed', label: '200 Lookup failed without bank data', source: ['docs', 'code'], status: 200, body: { '...': '{{res}}', status: 'failed', data: null } },
    ...v2Failures,
  ],
};

export const lookupFlow: Flow = {
  name: FLOW,
  description: 'FP bank lookup by mobile number, including the polling route.',
  resources: [{ type: 'bank_account_lookup', idPrefix: 'bal_', sample }],
  endpoints: [create, get],
};
