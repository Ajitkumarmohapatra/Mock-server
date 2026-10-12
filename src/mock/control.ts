import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Router, type Request } from 'express';
import { mockToken } from '../routes/auth.ts';
import { resetScenario, SCENARIOS } from '../scenarios/index.ts';
import {
  advance,
  allotPendingPurchases,
  approveKyc,
  collectSipInstallments,
  moveMarket,
  moveWithdrawals,
  settleInitiatedPayments,
  settleOpenMandates,
} from '../state/advance.ts';
import { portfolioSummary } from '../state/portfolio.ts';
import { OUTCOME_CHOICES, state, type OutcomeKey } from '../state/store.ts';
import { withdrawalPhase } from '../state/transactions.ts';
import { maskMobile, maskPan } from '../state/user.ts';
import { API_VARIANTS, findVariant } from '../variants/index.ts';
import { mockPublicKey } from './envelope.ts';
import { addFault, faultSettings, removeFault, resetFaults, type AuthFailure, type FaultMode } from './faults.ts';
import { clearLogs, getLogs, mask } from './log.ts';
import { lanUrl, port } from './net.ts';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

export const control = Router();

let lastApp: { at: string; appEnv: string | null; platform: string | null; version: string | null } | null = null;
let routeList: string[] = [];

export function setRouteList(routes: string[]): void {
  routeList = routes;
}

export function noteAppRequest(req: Request): void {
  const header = (name: string) => (typeof req.headers[name] === 'string' ? (req.headers[name] as string) : null);
  if (header('client') !== 'blinkmoney-mobile') return;
  lastApp = { at: new Date().toISOString(), appEnv: header('app-env'), platform: header('platform'), version: header('version') };
}

const EVENTS: Record<string, { label: string; run: () => string }> = {
  approve_kyc: {
    label: 'Approve KYC',
    run: () => {
      approveKyc();
      return 'KYC is now verified. Held orders resume placement.';
    },
  },
  collect_sip: {
    label: 'Collect SIP installment (success)',
    run: () => `${collectSipInstallments(true)} SIP installment(s) debited and now getting invested.`,
  },
  collect_sip_failed: {
    label: 'Collect SIP installment (bank fails)',
    run: () => `${collectSipInstallments(false)} SIP installment(s) failed at the bank.`,
  },
  allot_units: {
    label: 'Allot units for money getting invested',
    run: () => `${allotPendingPurchases()} payment(s) allotted to the portfolio.`,
  },
  settle_payments: {
    label: 'Bank confirms in-progress payments',
    run: () => `${settleInitiatedPayments()} payment(s) marked successful.`,
  },
  mandates_approve: {
    label: 'Bank approves waiting AutoPay',
    run: () => `${settleOpenMandates('approved')} AutoPay mandate(s) approved.`,
  },
  mandates_reject: {
    label: 'Bank rejects waiting AutoPay',
    run: () => `${settleOpenMandates('rejected')} AutoPay mandate(s) rejected.`,
  },
  withdrawals_processing: {
    label: 'Withdrawals sent to fund house',
    run: () => `${moveWithdrawals('processing')} withdrawal part(s) now processing.`,
  },
  withdrawals_paid: {
    label: 'Withdrawals paid out',
    run: () => `${moveWithdrawals('paid_out')} withdrawal part(s) paid out.`,
  },
  withdrawals_failed: {
    label: 'Withdrawals not accepted',
    run: () => `${moveWithdrawals('not_accepted')} withdrawal part(s) rejected. Units returned.`,
  },
  market_up: {
    label: 'Market up 5%',
    run: () => {
      moveMarket(5);
      return 'All fund NAVs moved up 5%.';
    },
  },
  market_down: {
    label: 'Market down 5%',
    run: () => {
      moveMarket(-5);
      return 'All fund NAVs moved down 5%.';
    },
  },
};

function magicLink(): string {
  const params = new URLSearchParams({ userId: state.user.id, token: mockToken(state.user.id) });
  return `blinkmoney://app-login?${params.toString()}`;
}

function scenarioInfo() {
  const scenario = SCENARIOS.find((s) => s.id === state.scenario);
  return { id: state.scenario, title: scenario?.title ?? state.scenario, description: scenario?.description ?? '' };
}

export function stateSnapshot() {
  const u = state.user;
  return {
    user: {
      id: u.id,
      name: [u.firstName, u.lastName].filter(Boolean).join(' ') || null,
      mobile: maskMobile(u.mobile),
      pan: maskPan(u.panNumber),
      isPanVerified: u.isPanVerified,
      isEmailVerified: u.isEmailVerified,
      hasInvestmentAccount: u.hasInvestmentAccount,
      status: u.status,
    },
    kyc: { stage: state.kyc.stage, hasSignature: state.kyc.hasSignature },
    banks: state.banks.map((b) => ({ id: b.id, bank: b.bankName, last4: b.accountNumber.slice(-4), status: b.status, remarks: b.remarks })),
    bankFetches: state.rpd.map((t) => ({ id: t.id, status: t.status, bankAccountId: t.bankAccountId })),
    orders: state.orders.map((o) => ({
      id: o.id,
      kind: o.systematic ? `${o.frequency} SIP` : 'lumpsum',
      amount: o.amount,
      status: o.deleted ? `${o.status} (deleted)` : o.status,
      bankId: o.bankId,
      nextInstallmentDate: o.nextInstallmentDate,
    })),
    mandates: state.mandates.map((m) => ({ id: m.id, orderId: m.orderId, status: m.status })),
    payments: state.payments.map((p) => ({ id: p.id, orderId: p.orderId, status: p.status })),
    purchases: state.purchases.map((p) => ({ id: p.id, orderId: p.orderId, amount: p.amount, state: p.state })),
    folios: state.folios.map((f) => ({ folio: f.folioNumber, orderId: f.orderId, fundId: f.fundId, units: f.units, invested: f.invested })),
    withdrawals: state.withdrawals.map((w) => ({ id: w.id, status: w.status, phase: withdrawalPhase(w), amount: w.parts.reduce((t, p) => t + p.amount, 0) })),
    nominees: state.nominees.length,
    flows: state.flows.map((f) => ({ id: f.id, kind: f.kind, status: f.status, outcome: f.outcome })),
    navs: state.navs,
    portfolio: (({ totalInvestedAmount, currentMarketValue, returnsAndLoss, pendingInvestmentAmount }) => ({
      totalInvestedAmount,
      currentMarketValue,
      returnsAndLoss,
      pendingInvestmentAmount,
    }))(portfolioSummary()),
  };
}

control.get('/api/status', (_req, res) => {
  res.json({
    version: pkg.version,
    port,
    localUrl: `http://localhost:${port}`,
    lanUrl: lanUrl(),
    appCommand: `APP_ENV=uat API_URL=${lanUrl()} PAYLOAD_ENC_KEY=${mockPublicKey} npx expo start --dev-client`,
    scenario: scenarioInfo(),
    scenarios: SCENARIOS.map(({ id, group, title, description }) => ({ id, group, title, description })),
    outcomes: state.outcomes,
    outcomeChoices: OUTCOME_CHOICES,
    delaySeconds: state.delaySeconds,
    faults: faultSettings,
    events: Object.entries(EVENTS).map(([id, e]) => ({ id, label: e.label })),
    routes: routeList,
    lastApp,
    magicLink: magicLink(),
  });
});

control.get('/api/state', (_req, res) => {
  advance();
  res.json(stateSnapshot());
});

control.post('/api/scenario', (req, res) => {
  const id = String(req.body?.id ?? state.scenario);
  if (!SCENARIOS.some((s) => s.id === id)) {
    res.status(400).json({ message: `Unknown scenario ${id}` });
    return;
  }
  resetScenario(id);
  resetFaults();
  res.json({ ok: true, scenario: scenarioInfo() });
});

control.post('/api/outcomes', (req, res) => {
  const key = String(req.body?.key) as OutcomeKey;
  const value = String(req.body?.value);
  const choices = OUTCOME_CHOICES[key] as readonly string[] | undefined;
  if (!choices || !choices.includes(value)) {
    res.status(400).json({ message: `Invalid outcome ${key}=${value}` });
    return;
  }
  (state.outcomes as Record<string, string>)[key] = value;
  res.json({ ok: true, outcomes: state.outcomes });
});

control.post('/api/delay', (req, res) => {
  const seconds = Number(req.body?.seconds);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 120) {
    res.status(400).json({ message: 'Delay must be between 0 and 120 seconds' });
    return;
  }
  state.delaySeconds = seconds;
  res.json({ ok: true, delaySeconds: seconds });
});

control.post('/api/events', (req, res) => {
  const event = EVENTS[String(req.body?.id)];
  if (!event) {
    res.status(400).json({ message: 'Unknown event' });
    return;
  }
  res.json({ ok: true, message: event.run() });
});

control.post('/api/faults', (req, res) => {
  const b = req.body ?? {};
  const mode = String(b.mode) as FaultMode;
  if (!['status', 'timeout', 'network', 'delay'].includes(mode) || typeof b.path !== 'string' || !b.path) {
    res.status(400).json({ message: 'A fault needs a path and a mode of status, timeout, network or delay' });
    return;
  }
  const fault = addFault({
    method: typeof b.method === 'string' && b.method ? b.method.toUpperCase() : '*',
    path: b.path,
    mode,
    status: b.status === undefined ? undefined : Number(b.status),
    body: b.body ?? undefined,
    delayMs: b.delayMs === undefined ? undefined : Number(b.delayMs),
    once: b.once !== false,
  });
  res.json({ ok: true, fault });
});

control.get('/api/variants', (_req, res) => {
  res.json(API_VARIANTS);
});

control.post('/api/variants/apply', (req, res) => {
  const b = req.body ?? {};
  const endpoint = API_VARIANTS.find((e) => e.method === b.method && e.path === b.path);
  const variant = findVariant(String(b.method), String(b.path), String(b.id));
  if (!endpoint || !variant) {
    res.status(400).json({ message: 'Unknown API scenario' });
    return;
  }
  const mode: FaultMode = variant.id === 'timeout' ? 'timeout' : variant.id === 'network-error' ? 'network' : 'status';
  const fault = addFault({
    method: endpoint.method,
    path: endpoint.path,
    mode,
    status: variant.status || undefined,
    body: variant.body ?? undefined,
    once: b.once !== false,
    label: `${endpoint.title}: ${variant.label}`,
  });
  res.json({ ok: true, fault });
});

control.post('/api/faults/remove', (req, res) => {
  removeFault(Number(req.body?.id));
  res.json({ ok: true });
});

control.post('/api/faults/clear', (_req, res) => {
  resetFaults();
  res.json({ ok: true });
});

control.post('/api/latency', (req, res) => {
  const ms = Number(req.body?.ms);
  faultSettings.latencyMs = Number.isFinite(ms) && ms >= 0 ? Math.min(ms, 60_000) : 0;
  res.json({ ok: true, latencyMs: faultSettings.latencyMs });
});

control.post('/api/auth-failure', (req, res) => {
  const mode = String(req.body?.mode) as AuthFailure;
  faultSettings.authFailure = ['unauthorized', 'session_expired'].includes(mode) ? mode : 'off';
  res.json({ ok: true, authFailure: faultSettings.authFailure });
});

control.get('/api/logs', (req, res) => {
  res.json(getLogs(Number(req.query.since ?? 0)));
});

control.post('/api/logs/clear', (_req, res) => {
  clearLogs();
  res.json({ ok: true });
});

control.get('/api/report', (_req, res) => {
  const logs = getLogs().slice(-100);
  res.setHeader('Content-Disposition', `attachment; filename="blinkmoney-mock-report-${Date.now()}.json"`);
  res.json({
    generatedAt: new Date().toISOString(),
    mockVersion: pkg.version,
    scenario: scenarioInfo(),
    outcomes: state.outcomes,
    delaySeconds: state.delaySeconds,
    faults: faultSettings,
    lastApp,
    state: mask(stateSnapshot()),
    recentRequests: logs,
    recentErrors: logs.filter((l) => l.status >= 400 || l.status === 0 || l.note),
  });
});

control.get('/', (_req, res) => {
  res.sendFile(fileURLToPath(new URL('../dashboard/index.html', import.meta.url)));
});
