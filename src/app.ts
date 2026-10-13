import { readFileSync } from 'node:fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import { controlRouter } from './control.ts';
import { partnerRouter } from './engine/partner.ts';
import { pageSettingsRouter, pagesRouter } from './pages/hosted.ts';
import { webhookRouter } from './webhooks.ts';

const dashboard = new URL('./dashboard/index.html', import.meta.url);

function isLocalPeer(req: Request): boolean {
  const address = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
  return address === '127.0.0.1' || address === '::1' || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(address);
}

/** Dashboard, control API and partner routes are for this machine and its local network only. */
function localOnly(req: Request, res: Response, next: NextFunction): void {
  if (isLocalPeer(req)) next();
  else res.status(403).json({ error: 'The partner mock only accepts local network requests.' });
}

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  app.use(localOnly);

  app.get('/', (_req, res) => res.redirect('/__mock/'));
  app.get(['/__mock', '/__mock/'], (_req, res) => res.type('html').send(readFileSync(dashboard, 'utf8')));
  app.use('/__mock/api/webhooks', webhookRouter);
  app.use('/__mock/api/pages', pageSettingsRouter);
  app.use('/__mock/api', controlRouter);
  app.use('/__mock', (_req, res) => {
    res.status(404).json({ error: 'Unknown dashboard API path.' });
  });
  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });
  app.use('/mock-pages', pagesRouter);
  app.use(partnerRouter);

  app.use((error: Error & { type?: string; status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    if (error.type === 'entity.parse.failed') {
      res.status(400).json({ error: { message: 'Invalid JSON string, please check message structure for valid data types and syntax', status: 400 } });
      return;
    }
    res.status(error.status ?? 500).json({ error: { status: 500, code: 'mock_internal_error', message: error.message, errors: null } });
  });
  return app;
}
