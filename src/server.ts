import { execFile } from 'node:child_process';
import { createApp } from './app.ts';
import { endpoints, flows } from './catalogue/index.ts';
import { coreServerUrl, port, publicUrl } from './net.ts';
import { runPreflight } from './preflight.ts';

const dashboardUrl = `http://localhost:${port}/__mock/`;

function openBrowser(url: string): void {
  if (process.env.MOCK_NO_OPEN === '1') return;
  if (process.platform === 'darwin') execFile('open', [url], () => undefined);
  else if (process.platform === 'win32') execFile('cmd', ['/c', 'start', '', url], () => undefined);
  else execFile('xdg-open', [url], () => undefined);
}

function printBanner(): void {
  const preflight = runPreflight();
  const marks = { ok: 'OK  ', warn: 'WARN', error: 'FAIL' } as const;
  const presets = endpoints.reduce((sum, endpoint) => sum + endpoint.presets.length, 0);
  const lines = [
    '',
    '  BlinkMoney PARTNER MOCK (Fintech Primitives, Cybrilla POA, Decentro, Razorpay IFSC)',
    `  ${flows.length} flows, ${endpoints.length} partner APIs, ${presets} response types. Nothing is forwarded to real partners.`,
    '',
    `  QA dashboard        ${dashboardUrl}`,
    `  Partner base URL    http://localhost:${port}`,
    `  Hosted pages at     ${publicUrl}/mock-pages`,
    `  Webhooks go to      ${coreServerUrl}/api/v1/fp/webhook/events`,
    '',
    '  core-server .env must contain:',
    `    FP_BASE_URL=http://localhost:${port}`,
    `    FP_PRE_VER_BASE_URL=http://localhost:${port}`,
    '    BACKEND_DOMAIN=http://localhost',
    '    FRONTEND_DOMAIN=http://localhost:8081',
    `    HTTPS_PROXY=http://localhost:${port}      (Decentro, Razorpay IFSC: hardcoded https URLs)`,
    '    NO_PROXY=localhost,127.0.0.1',
    '',
    `  Checked ${preflight.envPath}:`,
    ...preflight.checks.map((check) => `    ${marks[check.level]}  ${check.message}`),
    '',
    preflight.safe ? '  Partner mocking is SAFE to use.' : '  FIX THE FAIL LINES ABOVE before testing: core-server could still reach real partners.',
    '',
    '  Press Ctrl+C to stop.',
    '',
  ];
  console.log(lines.join('\n'));
}

const server = createApp().listen(port, '0.0.0.0', () => {
  printBanner();
  openBrowser(dashboardUrl);
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`\n  Port ${port} is already in use. Stop the other program, or run with PORT=<free port>.\n`);
  } else {
    console.error(`\n  Partner mock failed to start: ${error.message}\n`);
  }
  process.exit(1);
});

function shutdown(): void {
  console.log('\n  Partner mock stopped.');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
