import { Router, type Request } from 'express';
import { applyMandateOutcome, applyPaymentOutcome, applyRpdOutcome } from '../state/advance.ts';
import { nextId, state, type Flow, type FlowKind } from '../state/store.ts';

export const flows = Router();

const TITLES: Record<FlowKind, string> = {
  payment: 'UPI payment',
  mandate: 'AutoPay (mandate) approval',
  rpd: 'Fetch bank account with ₹1 UPI',
  kyc: 'DigiLocker and e-sign',
};

const MESSAGES: Record<string, string> = {
  'payment:success': 'Payment successful.',
  'payment:failed': 'The bank declined this payment.',
  'payment:pending': 'The payment is still processing at the bank.',
  'payment:cancelled': 'You cancelled the payment. Nothing was debited.',
  'mandate:approved': 'AutoPay approved by the bank.',
  'mandate:rejected': 'The bank rejected this AutoPay.',
  'mandate:cancelled': 'AutoPay was cancelled.',
  'mandate:pending': 'AutoPay submitted. Waiting for the bank.',
  'rpd:success': '₹1 paid. Your bank account was fetched.',
  'rpd:failure': 'The ₹1 payment failed.',
  'rpd:expired': 'This verification link expired.',
  'rpd:pending': 'Waiting for your UPI app. Nothing changed yet.',
};

function outcomeFor(kind: FlowKind): string {
  if (kind === 'payment') return state.outcomes.payment;
  if (kind === 'mandate') return state.outcomes.mandate;
  if (kind === 'rpd') return state.outcomes.bankFetch;
  return state.outcomes.kyc;
}

function returnUrl(flow: Flow): string | null {
  if (flow.kind === 'payment') return `blinkmoney://wealth/sip/payment-status?investmentOrderId=${flow.orderId}`;
  if (flow.kind === 'mandate') return `blinkmoney://wealth/sip/bank-account/verify-mandate?investmentOrderId=${flow.orderId}`;
  return null;
}

export function createFlow(req: Request, kind: FlowKind, refId: string, orderId: string | null): string {
  const flow: Flow = { id: nextId('FLOW'), kind, refId, orderId, status: 'open', outcome: null };
  state.flows.push(flow);
  return `${req.protocol}://${req.get('host')}/__mock/flow/${flow.id}`;
}

function apply(flow: Flow, outcome: string): void {
  if (flow.kind === 'payment') {
    const payment = state.payments.find((p) => p.id === flow.refId);
    if (payment) applyPaymentOutcome(payment, outcome);
  }
  if (flow.kind === 'mandate') {
    const mandate = state.mandates.find((m) => m.id === flow.refId);
    if (mandate) applyMandateOutcome(mandate, outcome);
  }
  if (flow.kind === 'rpd') {
    const txn = state.rpd.find((t) => t.id === flow.refId);
    if (txn) applyRpdOutcome(txn, outcome);
  }
}

function page(title: string, flowId: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>
body{font-family:-apple-system,system-ui,sans-serif;margin:0;padding:32px 20px;background:#f4f7f2;color:#1b2a1d;text-align:center}
.card{max-width:420px;margin:0 auto;background:#fff;border-radius:16px;padding:28px 20px;box-shadow:0 2px 12px rgba(0,0,0,.08)}
.tag{display:inline-block;font-size:12px;padding:4px 10px;border-radius:99px;background:#fff3cd;color:#7a5b00;margin-bottom:12px}
.spin{width:36px;height:36px;border:4px solid #d9e8d2;border-top-color:#3a7d2c;border-radius:50%;margin:20px auto;animation:s 1s linear infinite}
@keyframes s{to{transform:rotate(360deg)}}a.btn{display:inline-block;margin-top:16px;padding:12px 20px;border-radius:10px;background:#3a7d2c;color:#fff;text-decoration:none}
p{line-height:1.5}</style></head><body><div class="card"><div class="tag">BlinkMoney mock · not a real partner page</div>
<h2>${title}</h2><div id="spin" class="spin"></div><p id="msg">Processing…</p><div id="actions"></div></div>
<script>
setTimeout(async function(){
  var out=document.getElementById('msg'),acts=document.getElementById('actions');
  try{
    var r=await fetch('/__mock/flow/${flowId}/complete',{method:'POST'});var d=await r.json();
    document.getElementById('spin').remove();
    out.textContent=d.message;
    if(d.returnUrl){var a=document.createElement('a');a.className='btn';a.href=d.returnUrl;a.textContent='Return to BlinkMoney';acts.appendChild(a);}
    var p=document.createElement('p');p.textContent='You can close this page to go back to the app.';acts.appendChild(p);
  }catch(e){out.textContent='The mock server could not be reached.';}
},1500);
</script></body></html>`;
}

flows.get('/__mock/kyc/:step', (_req, res) => {
  res
    .type('html')
    .send(
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;padding:24px">' +
        '<h3>Mock KYC</h3><p>DigiLocker and e-sign are simulated automatically by the mock server while the app waits. ' +
        'Choose the KYC outcome in the QA dashboard, then return to the app.</p></body>',
    );
});

flows.get('/__mock/flow/:id', (req, res) => {
  const flow = state.flows.find((f) => f.id === req.params.id);
  if (!flow) {
    res.status(404).type('html').send('<p>This mock flow does not exist. The scenario may have been reset.</p>');
    return;
  }
  res.type('html').send(page(TITLES[flow.kind], flow.id));
});

flows.post('/__mock/flow/:id/complete', (req, res) => {
  const flow = state.flows.find((f) => f.id === req.params.id);
  if (!flow) {
    res.status(404).json({ message: 'This mock flow does not exist. The scenario may have been reset.' });
    return;
  }
  if (flow.status === 'open') {
    flow.outcome = outcomeFor(flow.kind);
    flow.status = 'done';
    apply(flow, flow.outcome);
  }
  const outcome = flow.outcome ?? '';
  const message =
    outcome === 'no_return'
      ? 'Simulating a partner that never reports back. Nothing changed.'
      : (MESSAGES[`${flow.kind}:${outcome}`] ?? 'KYC is simulated automatically while the app waits.');
  res.json({ outcome, message, returnUrl: outcome === 'no_return' ? null : returnUrl(flow) });
});
