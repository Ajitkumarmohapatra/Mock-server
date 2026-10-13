import { randomBytes } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { getMeta, listObjects, type PartnerObject } from '../engine/store.ts';
import { istDate, istTimestamp, istTimestampCompact } from '../engine/time.ts';
import { addLog } from '../log.ts';
import { coreServerUrl, isLocalUrl, publicUrl } from '../net.ts';
import { applyObject, currentObject, decentroRpdCallback, deliverLater } from '../webhooks.ts';

type Kind = 'digilocker' | 'esign' | 'mandate' | 'checkout' | 'upi';

interface Callback {
  method: 'GET' | 'POST';
  url: string | null;
  query?: Record<string, string>;
  form?: Record<string, string>;
  json?: Record<string, unknown>;
  /** Partner notifications (not browser redirects) are skipped when auto webhooks are off. */
  notification?: boolean;
}

interface QueuedWebhook {
  type: string;
  objectType: string;
  id: string;
  delayMs: number;
  change?: PartnerObject;
}

interface Outcome {
  id: string;
  label: string;
  /** Updates the fake partner's objects and returns the callback the partner's page would make. */
  apply: (id: string) => { callback: Callback; webhooks: QueuedWebhook[] };
}

interface PageKind {
  kind: Kind;
  label: string;
  objectType: string;
  outcomes: Outcome[];
}

function withoutFields(fields: unknown, remove: string[]): string[] {
  return Array.isArray(fields) ? fields.filter((field) => !remove.includes(String(field))).map(String) : [];
}

function proofOutcome(id: string, label: string, status: 'fetched' | 'failed', callbackStatus: string): Outcome {
  return {
    id,
    label,
    apply: (formId) => {
      const form = currentObject('kyc_form', formId);
      const proof = (form.proof_details ?? {}) as PartnerObject;
      const change: PartnerObject = { proof_details: { ...proof, status }, updated_at: istTimestampCompact() };
      if (status === 'fetched') {
        const needed = withoutFields((form.requirements as PartnerObject | null)?.fields_needed, ['identity_proof', 'address']);
        change.requirements = { fields_needed: needed.length > 0 ? needed : null };
        if (needed.length === 0) {
          change.status = 'awaiting_esign';
          change.awaiting_esign_at = istTimestampCompact();
          change.esign_details = { esign_url: `${publicUrl}/mock-pages/esign/${formId}`, status: 'pending' };
        }
      }
      applyObject('kyc_form', { ...form, ...change });
      return { callback: { method: 'GET', url: String(form.proof_details_callback_url ?? '') || null, query: { status: callbackStatus } }, webhooks: [] };
    },
  };
}

function esignOutcome(id: string, label: string, success: boolean): Outcome {
  return {
    id,
    label,
    apply: (formId) => {
      const form = currentObject('kyc_form', formId);
      const esign = (form.esign_details ?? {}) as PartnerObject;
      if (success) {
        applyObject('kyc_form', {
          ...form,
          status: 'awaiting_submission',
          awaiting_submission_at: istTimestampCompact(),
          esign_details: { ...esign, status: 'successful' },
          updated_at: istTimestampCompact(),
        });
      }
      return {
        callback: { method: 'GET', url: String(form.esign_callback_url ?? '') || null, query: { status: success ? 'successful' : 'failed' } },
        webhooks: success
          ? [{ type: 'kyc_form.submitted', objectType: 'kyc_form', id: formId, delayMs: 5000, change: { status: 'submitted', submitted_at: istTimestampCompact() } }]
          : [],
      };
    },
  };
}

function mandateOutcome(id: string, label: string, approved: boolean, reason: string | null): Outcome {
  return {
    id,
    label,
    apply: (authId) => {
      const auth = currentObject('mandate_auth', authId);
      const mandateId = String(auth.mandate_id ?? '');
      const now = istTimestamp();
      applyObject('mandate_auth', { ...auth, status: approved ? 'SUCCESS' : 'FAILED', failed_reason: reason, failed_at: approved ? null : now });
      const webhooks: QueuedWebhook[] = [];
      if (mandateId) {
        const mandate = currentObject('mandate', mandateId);
        const change: PartnerObject = approved
          ? { mandate_status: 'APPROVED', approved_at: now, rejected_reason: null, umrn: `MOCK${randomBytes(14).toString('hex').toUpperCase()}` }
          : { mandate_status: 'REJECTED', rejected_at: now, rejected_reason: reason };
        applyObject('mandate', { ...mandate, ...change });
        webhooks.push({ type: approved ? 'mandate.approved' : 'mandate.rejected', objectType: 'mandate', id: mandateId, delayMs: 1500 });
      }
      const form: Record<string, string> = { paymentId: String(auth.id), status: approved ? 'success' : 'failure' };
      if (reason) form.failureReason = reason;
      return { callback: { method: 'POST', url: String(getMeta('mandate_auth', authId).payment_postback_url ?? '') || null, form }, webhooks };
    },
  };
}

function linkedPurchases(payment: PartnerObject): PartnerObject[] {
  const orderIds = Array.isArray(payment.amc_order_ids) ? payment.amc_order_ids.map(String) : [];
  return listObjects('mf_purchase').filter((purchase) => orderIds.includes(String(purchase.old_id)));
}

function checkoutOutcome(id: string, label: string, status: 'SUCCESS' | 'FAILED' | 'PENDING', failureCode: string | null, failedReason: string | null): Outcome {
  return {
    id,
    label,
    apply: (paymentId) => {
      const payment = currentObject('payment', paymentId);
      const now = istTimestamp();
      applyObject('payment', {
        ...payment,
        status,
        failure_code: failureCode,
        failed_reason: failedReason,
        failed_at: status === 'FAILED' ? now : null,
        debit_confirmed_at: status === 'SUCCESS' ? now : null,
        payment_reference: status === 'SUCCESS' ? `pay_${randomBytes(16).toString('hex')}` : (payment.payment_reference ?? null),
      });
      const event = status === 'SUCCESS' ? 'success' : status === 'FAILED' ? 'failed' : 'pending';
      const webhooks: QueuedWebhook[] = [{ type: `payment.${event}`, objectType: 'payment', id: paymentId, delayMs: 1500 }];
      if (status === 'SUCCESS') {
        for (const purchase of linkedPurchases(payment)) {
          const amount = Number(purchase.amount ?? 0);
          const nav = Number(purchase.purchased_price ?? 0) || 779.4521;
          webhooks.push({
            type: 'mf_purchase.successful',
            objectType: 'mf_purchase',
            id: String(purchase.id),
            delayMs: 6000,
            change: {
              state: 'successful',
              succeeded_at: istTimestamp(),
              traded_on: istDate(0),
              allotted_nav_date: istDate(0),
              purchased_amount: amount,
              purchased_price: nav,
              allotted_units: Math.round((amount / nav) * 1000) / 1000,
              failure_code: null,
            },
          });
        }
      }
      const form: Record<string, string> = { paymentId: String(payment.id), status: event === 'failed' ? 'failure' : event };
      if (failureCode) form.failureCode = failureCode;
      if (failedReason) form.failureReason = failedReason;
      return { callback: { method: 'POST', url: String(getMeta('payment', paymentId).payment_postback_url ?? '') || null, form }, webhooks };
    },
  };
}

/**
 * Reverse penny drop: the user pays Rs 1 by UPI. The stored transaction drives core-server's status poll
 * (GET /v3/payments/transaction/status); the callback is Decentro's v3 collections notification.
 */
function rpdOutcome(
  id: string,
  label: string,
  status: 'SUCCESS' | 'FAILED' | 'EXPIRED',
  description: string,
  accountType: string | null,
  errorKey: string | null = null,
  providerMessage: string | null = null,
): Outcome {
  return {
    id,
    label,
    apply: (txnId) => {
      const txn = currentObject('rpd_transaction', txnId);
      const paid = status === 'SUCCESS';
      const reference = String(Math.floor(100_000_000_000 + Math.random() * 899_999_999_999));
      const change: PartnerObject = {
        transaction_status: status,
        transaction_status_description: description,
        payer_name: paid ? (txn.payer_name ?? 'Test User') : null,
        payer_vpa: status === 'EXPIRED' ? null : (txn.payer_vpa ?? 'testuser@upi'),
        payer_account_number: paid ? (accountType === 'PPIWALLET' ? 'PPIW0000XXXX1234' : 'XXXXXXXX1234') : null,
        payer_account_ifsc: paid ? (accountType === 'PPIWALLET' ? 'PYTM0123456' : 'HDFC0000001') : null,
        payer_account_type: accountType,
        bank_reference_number: status === 'EXPIRED' ? null : reference,
        npci_txn_id: status === 'EXPIRED' ? null : `YBL${randomBytes(16).toString('hex')}`,
        transaction_authentication_timestamp: paid ? istTimestamp().slice(0, 19) + '.000000' : null,
        error_key: errorKey,
        provider_message: providerMessage,
      };
      const saved = applyObject('rpd_transaction', { ...txn, ...change });
      return {
        callback: {
          method: 'POST',
          url: `${coreServerUrl}/api/v1/decentro/rpd/callback`,
          notification: true,
          json: decentroRpdCallback(saved),
        },
        webhooks: [],
      };
    },
  };
}

export const pageKinds: PageKind[] = [
  {
    kind: 'digilocker',
    label: 'KYC DigiLocker (Aadhaar fetch)',
    objectType: 'kyc_form',
    outcomes: [
      proofOutcome('success', 'Aadhaar details fetched', 'fetched', 'successful'),
      proofOutcome('failed', 'Fetch failed', 'failed', 'failed'),
      proofOutcome('user_cancelled', 'User cancelled on DigiLocker', 'failed', 'cancelled'),
    ],
  },
  {
    kind: 'esign',
    label: 'KYC eSign (Aadhaar OTP signature)',
    objectType: 'kyc_form',
    outcomes: [esignOutcome('success', 'eSign completed', true), esignOutcome('failed', 'eSign failed or abandoned', false)],
  },
  {
    kind: 'mandate',
    label: 'AutoPay mandate authorization',
    objectType: 'mandate_auth',
    outcomes: [
      mandateOutcome('approved', 'Mandate approved', true, null),
      mandateOutcome('user_cancelled', 'Rejected: Transaction canceled or not completed by user', false, 'Transaction canceled or not completed by user'),
      mandateOutcome('collect_expired', 'Rejected: Collect expired', false, 'Collect expired'),
      mandateOutcome('bank_declined', 'Rejected: Mandate declined by remitter bank', false, 'Mandate declined by remitter bank'),
      mandateOutcome('invalid_mpin', 'Rejected: Invalid MPIN', false, 'Invalid MPIN'),
    ],
  },
  {
    kind: 'upi',
    label: 'Bank verification: Rs 1 UPI payment (Decentro reverse penny drop)',
    objectType: 'rpd_transaction',
    outcomes: [
      rpdOutcome('success', 'Paid from a savings account', 'SUCCESS', 'Validation was successfully performed', 'SAVINGS'),
      rpdOutcome('success_wallet', 'Paid from a wallet (PPI)', 'SUCCESS', 'Validation was successfully performed', 'PPIWALLET'),
      rpdOutcome('failed_balance', 'Failed: insufficient balance', 'FAILED', 'Validation request failed', null, 'error_provider_error', 'Insufficient balance in the account'),
      rpdOutcome('failed_blocked', 'Failed: not permitted by beneficiary bank', 'FAILED', 'Validation request failed', null, 'error_validation_blocked', 'Transaction not permitted by the beneficiary bank.'),
      rpdOutcome('expired', 'Not paid: link expired', 'EXPIRED', 'Validation link expired', null),
    ],
  },
  {
    kind: 'checkout',
    label: 'Lumpsum / daily SIP payment checkout',
    objectType: 'payment',
    outcomes: [
      checkoutOutcome('success', 'Payment successful', 'SUCCESS', null, null),
      checkoutOutcome('pending', 'Payment pending', 'PENDING', null, null),
      checkoutOutcome(
        'insufficient_funds',
        'Failed: insufficient funds',
        'FAILED',
        'insufficient_funds',
        'Insufficient funds for payment. Please ensure your account has enough funds and retry',
      ),
      checkoutOutcome(
        'bank_declined',
        'Failed: declined by bank',
        'FAILED',
        'investor_bank_declined',
        'Payment is declined by your bank. Please contact your bank or try again with another account',
      ),
      checkoutOutcome('inactivity', 'Failed: left unpaid (inactivity)', 'FAILED', 'fp_payment_url_unused', 'Payment is failed by system due to inactivity'),
      checkoutOutcome(
        'bank_downtime',
        'Failed: bank or wallet gateway error',
        'FAILED',
        'bank_downtime',
        'Payment processing failed due to error at bank or wallet gateway. Please retry after sometime',
      ),
    ],
  },
];

interface PageSettings {
  seconds: number;
  outcome: string;
  autoWebhooks: boolean;
}

const settings = new Map<Kind, PageSettings>(pageKinds.map((page) => [page.kind, { seconds: 5, outcome: page.outcomes[0].id, autoWebhooks: true }]));

export function pageSettings() {
  return {
    kinds: pageKinds.map((page) => ({
      kind: page.kind,
      label: page.label,
      ...settings.get(page.kind)!,
      outcomes: page.outcomes.map(({ id, label }) => ({ id, label })),
    })),
  };
}

export function updatePageSettings(input: { kind?: string; seconds?: unknown; outcome?: unknown; autoWebhooks?: unknown }): void {
  const page = pageKinds.find((item) => item.kind === input.kind);
  if (!page) throw new Error(`Unknown page kind ${input.kind}`);
  const current = settings.get(page.kind)!;
  if (input.seconds !== undefined) {
    const seconds = Number(input.seconds);
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 300) throw new Error('Seconds must be 0 to 300.');
    current.seconds = seconds;
  }
  if (input.outcome !== undefined) {
    if (!page.outcomes.some((outcome) => outcome.id === input.outcome)) throw new Error(`Unknown outcome ${input.outcome}`);
    current.outcome = String(input.outcome);
  }
  if (input.autoWebhooks !== undefined) current.autoWebhooks = Boolean(input.autoWebhooks);
}

export function resetPageSettings(): void {
  for (const page of pageKinds) settings.set(page.kind, { seconds: 5, outcome: page.outcomes[0].id, autoWebhooks: true });
}

async function sendCallback(callback: Callback): Promise<{ url: string | null; status: number; location: string | null; error: string | null }> {
  if (!callback.url) return { url: null, status: 0, location: null, error: 'No callback URL is stored for this object (it was not created through the mock).' };
  const url = new URL(callback.url);
  for (const [key, value] of Object.entries(callback.query ?? {})) url.searchParams.set(key, value);
  if (!isLocalUrl(url.toString())) {
    return {
      url: url.toString(),
      status: 0,
      location: null,
      error: `Not calling ${url.origin}: it is not local. Set BACKEND_DOMAIN=http://localhost in core-server .env and restart it.`,
    };
  }
  try {
    const response = await fetch(url, {
      method: callback.method,
      redirect: 'manual',
      headers: callback.form
        ? { 'content-type': 'application/x-www-form-urlencoded' }
        : callback.json
          ? { 'content-type': 'application/json' }
          : undefined,
      body: callback.form ? new URLSearchParams(callback.form).toString() : callback.json ? JSON.stringify(callback.json) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    return { url: url.toString(), status: response.status, location: response.headers.get('location'), error: null };
  } catch (error) {
    return { url: url.toString(), status: 0, location: null, error: `core-server not reachable: ${(error as Error).message}` };
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

const UNSAFE_IN_SCRIPT = new RegExp(`[<>&${String.fromCharCode(0x2028, 0x2029)}]`, 'g');

/** JSON that is safe inside an inline <script>. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(UNSAFE_IN_SCRIPT, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/** Partner object ids: mfp_<hex>, kycf_<hex>, integers. */
const OBJECT_ID = /^[A-Za-z0-9_-]{1,64}$/;

function pageHtml(page: PageKind, id: string, current: PageSettings): string {
  const options = page.outcomes
    .map(
      (outcome) =>
        `<label><input type="radio" name="outcome" value="${escapeHtml(outcome.id)}" ${outcome.id === current.outcome ? 'checked' : ''}> ${escapeHtml(outcome.label)}</label>`,
    )
    .join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mock ${escapeHtml(page.label)}</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; font: 16px/1.5 system-ui, sans-serif; background: #f4f6fa; color: #1b2330; }
  main { max-width: 440px; margin: 0 auto; padding: 24px 16px; }
  .card { background: #fff; border-radius: 14px; padding: 20px; box-shadow: 0 2px 10px rgba(0,0,0,.06); }
  .tag { display: inline-block; font-size: 12px; font-weight: 700; letter-spacing: .04em; color: #8a5a00; background: #fff3d6; border-radius: 999px; padding: 2px 10px; }
  h1 { font-size: 20px; margin: 12px 0 4px; }
  .muted { color: #5b6677; font-size: 14px; word-break: break-all; }
  .count { font-size: 44px; font-weight: 800; text-align: center; margin: 16px 0 4px; }
  fieldset { border: 1px solid #dde3ec; border-radius: 10px; margin: 16px 0; padding: 8px 12px; }
  label { display: block; padding: 6px 0; }
  button { width: 100%; padding: 12px; border: 0; border-radius: 10px; background: #00a2e8; color: #fff; font-size: 16px; font-weight: 700; cursor: pointer; }
  button:focus-visible, input:focus-visible { outline: 3px solid #0b63ce; outline-offset: 2px; }
  #result { margin-top: 14px; font-size: 14px; }
  .error { color: #b42318; }
</style></head>
<body><main><div class="card">
  <span class="tag">FAKE PARTNER PAGE (MOCK)</span>
  <h1>${escapeHtml(page.label)}</h1>
  <div class="muted">${escapeHtml(page.objectType)} ${escapeHtml(id)}</div>
  <div class="count" id="count" aria-live="polite">${current.seconds}</div>
  <div class="muted" style="text-align:center">seconds until the outcome below is sent to core-server</div>
  <fieldset><legend>Outcome</legend>${options}</fieldset>
  <button id="finish" type="button">Finish now</button>
  <div id="result" role="status"></div>
</div></main>
<script>
  const kind = ${scriptJson(page.kind)};
  const id = ${scriptJson(id)};
  const mockOrigin = ${scriptJson(new URL(publicUrl).origin)};
  let left = ${Number(current.seconds)};
  let done = false;
  const countEl = document.getElementById('count');
  const resultEl = document.getElementById('result');
  const timer = setInterval(() => { left -= 1; countEl.textContent = String(Math.max(left, 0)); if (left <= 0) finish(); }, 1000);
  document.getElementById('finish').addEventListener('click', finish);
  if (left <= 0) finish();
  function showError(message) {
    resultEl.innerHTML = '<span class="error"></span>';
    resultEl.firstChild.textContent = message;
  }
  async function finish() {
    if (done) return;
    done = true;
    clearInterval(timer);
    const outcome = document.querySelector('input[name=outcome]:checked').value;
    resultEl.textContent = 'Sending outcome to core-server...';
    try {
      const response = await fetch('/mock-pages/' + kind + '/' + encodeURIComponent(id) + '/complete', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ outcome }),
      });
      const result = await response.json();
      if (!response.ok || result.error) { showError(result.error || 'Failed'); return; }
      const next = result.next;
      const inFrame = window.top !== window.self;
      const nextIsMock = next && new URL(next, location.href).origin === mockOrigin;
      if (next && (nextIsMock || !inFrame)) { resultEl.textContent = 'Done. Returning...'; location.href = next; return; }
      resultEl.textContent = 'Done (' + outcome + '). You can return to the app; it will pick up the result.';
    } catch (error) {
      showError('Could not reach the mock: ' + error.message);
    }
  }
</script></body></html>`;
}

export const pagesRouter = express.Router();
pagesRouter.use(express.json());

pagesRouter.get('/:kind/:id', (req: Request, res: Response) => {
  const page = pageKinds.find((item) => item.kind === req.params.kind);
  if (!page || !OBJECT_ID.test(String(req.params.id))) {
    res.status(404).type('text').send('Unknown mock page');
    return;
  }
  res.type('html').send(pageHtml(page, String(req.params.id), settings.get(page.kind)!));
});

pagesRouter.post('/:kind/:id/complete', async (req: Request, res: Response) => {
  const started = Date.now();
  const page = pageKinds.find((item) => item.kind === req.params.kind);
  const id = String(req.params.id);
  const outcome = page?.outcomes.find((item) => item.id === req.body?.outcome);
  if (!page || !outcome || !OBJECT_ID.test(id)) {
    res.status(400).json({ error: 'Unknown page or outcome.' });
    return;
  }
  const { callback, webhooks } = outcome.apply(id);
  const auto = settings.get(page.kind)!.autoWebhooks;
  const sent = callback.notification && !auto
    ? { url: callback.url, status: 0, location: null, error: null as string | null }
    : await sendCallback(callback);
  if (auto) {
    for (const hook of webhooks) deliverLater(hook.type, hook.objectType, hook.id, hook.delayMs, hook.change);
  }
  addLog({
    method: callback.method,
    path: sent.url ?? '(no callback url)',
    status: sent.status,
    durationMs: Date.now() - started,
    scenario: `page.${page.kind}`,
    request: callback.form ?? callback.query ?? {},
    response: { location: sent.location, error: sent.error },
    note: `hosted page ${page.kind} ${id} · ${outcome.id}${auto && webhooks.length > 0 ? ` · ${webhooks.length} webhook(s) queued` : ''}`,
  });
  res.json({ next: sent.location, callback: sent, error: sent.error });
});

export const pageSettingsRouter = express.Router();
pageSettingsRouter.use(express.json());
pageSettingsRouter.get('/settings', (_req: Request, res: Response) => {
  res.json(pageSettings());
});
pageSettingsRouter.post('/settings', (req: Request, res: Response) => {
  try {
    updatePageSettings(req.body ?? {});
    res.json(pageSettings());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});
