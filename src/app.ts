import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { control, noteAppRequest, setRouteList } from './mock/control.ts';
import { envelopeMiddleware } from './mock/envelope.ts';
import { faultMiddleware, resetFaults } from './mock/faults.ts';
import { addLog } from './mock/log.ts';
import { auth } from './routes/auth.ts';
import { flows } from './routes/flows.ts';
import { invest } from './routes/invest.ts';
import { onboarding } from './routes/onboarding.ts';
import { portfolio } from './routes/portfolio.ts';
import { resetScenario } from './scenarios/index.ts';
import { advance } from './state/advance.ts';
import { state } from './state/store.ts';

const API_ROUTERS: Router[] = [auth, onboarding, invest, portfolio];

const EXPECTED_404: [RegExp, string][] = [
  [/^\/api\/v1\/wealth\/investment-order\/[^/]+\/transactions/, 'core-server has no such route either; the app expects this 404.'],
  [/^\/api\/v1\/users\/pan\/pending/, 'core-server main has no such route; the app treats this 404 as "no pending PAN".'],
  [/^\/api\/(v1\/|v2\/)?(lamf|portfolio|lender)\b/, 'Loan against mutual funds is not reachable in the V2 app, so it is not mocked.'],
];

function listRoutes(): string[] {
  const routes: string[] = [];
  for (const router of API_ROUTERS) {
    const stack = (router as unknown as { stack: { route?: { path: string; methods: Record<string, boolean> } }[] }).stack;
    for (const layer of stack) {
      if (!layer.route) continue;
      for (const method of Object.keys(layer.route.methods)) routes.push(`${method.toUpperCase()} ${layer.route.path}`);
    }
  }
  return routes;
}

function cors(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST');
  res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] ?? '*');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

function requestLog(req: Request, res: Response, next: NextFunction): void {
  const started = Date.now();
  const send = res.json.bind(res);
  res.json = (payload: unknown) => {
    res.locals.body = payload;
    return send(payload);
  };
  noteAppRequest(req);
  const write = (status: number, note?: string) =>
    addLog({
      method: req.method,
      path: req.originalUrl,
      status,
      durationMs: Date.now() - started,
      scenario: state.scenario,
      request: req.body,
      response: res.locals.body ?? null,
      note: note ?? res.locals.mockError ?? res.locals.mockNote,
    });
  res.on('finish', () => write(res.statusCode));
  res.on('close', () => {
    if (!res.writableFinished) write(0, res.locals.mockNote ?? 'connection closed before a response');
  });
  next();
}

function methodGuard(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'POST' || req.method === 'HEAD') return next();
  res.status(405).json({
    statusCode: 405,
    error: 'Method Not Allowed',
    message: `HTTP method ${req.method} is not allowed. Only GET and POST are permitted.`,
  });
}

function notFound(req: Request, res: Response): void {
  const path = req.originalUrl.split('?')[0];
  const known = EXPECTED_404.find(([pattern]) => pattern.test(path));
  res.locals.mockNote = known ? known[1] : 'No mock for this route. The request was not forwarded anywhere.';
  res.status(404).json({
    message: `Cannot ${req.method} ${req.originalUrl}`,
    error: 'Not Found',
    statusCode: 404,
    mock: res.locals.mockNote,
  });
}

function errorHandler(error: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction): void {
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ statusCode: 400, message: error.message, error: 'Bad Request' });
    return;
  }
  res.locals.mockError = `Mock server bug: ${error.message}`;
  console.error(error);
  res.status(500).json({ statusCode: 500, message: 'Internal server error' });
}

export function createApp(scenario = process.env.MOCK_SCENARIO ?? 'new-user') {
  resetScenario(scenario);
  resetFaults();
  setRouteList(listRoutes());
  const app = express();
  app.disable('x-powered-by');
  app.use(cors);
  app.use(express.json({ limit: '16mb' }));
  app.use(express.urlencoded({ limit: '16mb', extended: true }));
  app.get('/', (_req, res) => res.redirect('/__mock/'));
  app.use('/__mock', control);
  app.use(flows);
  app.use('/api', requestLog, methodGuard, envelopeMiddleware, (_req, _res, next) => {
    advance();
    next();
  });
  app.use('/api', faultMiddleware);
  for (const router of API_ROUTERS) app.use(router);
  app.use('/api', notFound);
  app.use((_req, res) => {
    res.status(404).type('text').send('Not found. Open /__mock/ for the QA dashboard.');
  });
  app.use(errorHandler);
  return app;
}
