import type { Flow } from './types.ts';

export const cleverTapFlow: Flow = {
  name: 'CleverTap uploads',
  description: 'Event and profile uploads from core-server analytics.',
  resources: [],
  endpoints: [{
    id: 'clevertap.upload',
    flow: 'CleverTap uploads',
    partner: 'CleverTap',
    method: 'POST',
    host: 'in1.api.clevertap.com',
    path: '/1/upload',
    title: 'Upload event or profile',
    caller: 'CleverTapProvider.makeRequest (clevertap.provider.ts)',
    trigger: 'CleverTapProvider.sendEvent and updateProfile',
    reads: ['status', 'processed', 'unprocessed'],
    docs: 'https://developer.clevertap.com/docs/upload-events-api',
    defaultPreset: 'success',
    presets: [
      { id: 'success', label: '200 One record processed', source: ['docs'], status: 200, body: { status: 'success', processed: 1, unprocessed: [] } },
      { id: 'invalid_credentials', label: '401 Invalid Credentials', source: ['docs'], status: 401, body: { status: 'fail', error: 'Invalid Credentials' } },
      { id: 'service_unavailable', label: '503 Please come back later', source: ['docs'], status: 503, body: { status: 'fail', error: 'Please come back later' } },
    ],
  }],
};
