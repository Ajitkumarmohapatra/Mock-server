import { execFile } from 'node:child_process';
import { createApp } from './app.ts';
import { mockPublicKey } from './mock/envelope.ts';
import { lanAddresses, lanUrl, port } from './mock/net.ts';

const dashboardUrl = `http://localhost:${port}/__mock/`;

function openBrowser(url: string): void {
  if (process.env.MOCK_NO_OPEN === '1') return;
  if (process.platform === 'darwin') execFile('open', [url], () => undefined);
  else if (process.platform === 'win32') execFile('cmd', ['/c', 'start', '', url], () => undefined);
  else execFile('xdg-open', [url], () => undefined);
}

function printBanner(): void {
  const lan = lanAddresses();
  const lines = [
    '',
    '  BlinkMoney mock server is running (offline, no real backend or partner calls)',
    '',
    `  QA dashboard      ${dashboardUrl}`,
    `  iOS Simulator     http://localhost:${port}`,
    `  Android Emulator  http://10.0.2.2:${port}   (or run: adb reverse tcp:${port} tcp:${port})`,
    ...lan.map((ip) => `  Physical device   http://${ip}:${port}`),
    '',
    '  Start the app against this mock (from the v2-mobile-app folder):',
    `    APP_ENV=uat API_URL=${lanUrl()} PAYLOAD_ENC_KEY=${mockPublicKey.slice(0, 16)}… npx expo start --dev-client`,
    '  Copy the full command from the QA dashboard. Never omit API_URL with APP_ENV=uat.',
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
    console.error(
      `\n  Port ${port} is already in use (core-server or another mock may be running).\n` +
        `  Stop that program, or start this mock on another port, e.g. PORT=8090 npm start,\n` +
        `  and use the same port in API_URL.\n`,
    );
  } else {
    console.error(`\n  Mock server failed to start: ${error.message}\n`);
  }
  process.exit(1);
});

function shutdown(): void {
  console.log('\n  Mock server stopped.');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
