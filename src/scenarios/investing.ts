import { addDays, allotmentFromInstant, istDay } from '../state/dates.ts';
import { nextId, state, type Order } from '../state/store.ts';
import { addLumpsumPurchase } from '../state/advance.ts';
import {
  addMandate,
  addOrder,
  addPurchase,
  at,
  daysAgo,
  investedPurchase,
  LIQUID_FUND,
  liveMonthlySip,
  paidPurchase,
  readyToInvest,
  SIP_FUND,
  sipDay,
} from './helpers.ts';
import type { Scenario } from './index.ts';

function sip(status: Order['status'], extra: Partial<Order> = {}): Order {
  return addOrder({ fundId: SIP_FUND, amount: 2500, systematic: true, status, startDate: addDays(istDay(), 5), goal: 'New phone', ...extra });
}

function lumpsum(status: Order['status'], paymentStatus: 'PENDING' | 'INITIATED' | 'FAILED' | 'SUCCESS' | null): Order {
  const order = addOrder({ fundId: LIQUID_FUND, amount: 5000, systematic: false, status, consentVerified: true, goal: 'Emergency fund' });
  if (paymentStatus === null) return order;
  const purchase = addLumpsumPurchase(order, order.createdAt);
  state.payments.push({ id: nextId('FP_PT'), orderId: order.id, status: paymentStatus, checkoutUrl: null, createdAt: Date.now() });
  if (paymentStatus === 'FAILED') {
    purchase.state = 'failed';
    purchase.failureReason = 'We couldn’t collect the money — your bank didn’t complete the payment';
  }
  if (paymentStatus === 'SUCCESS') {
    const paidAt = new Date().toISOString();
    order.activatedAt = paidAt;
    purchase.state = 'paid';
    purchase.debitedAt = paidAt;
    purchase.expectedAllotmentAt = allotmentFromInstant(paidAt);
  }
  return order;
}

function cancelledSip(source: 'user' | 'bank'): void {
  readyToInvest();
  const order = liveMonthlySip([22.4, 23.1], false);
  order.status = 'order_cancelled';
  order.nextInstallmentDate = null;
  order.cancellation = { source, at: at(daysAgo(3), '08:00:00.000Z'), code: source === 'user' ? 'start_new_sip' : null };
  const mandate = state.mandates.find((m) => m.orderId === order.id);
  if (source === 'bank' && mandate) mandate.status = 'CANCELLED';
}

export const INVESTING_SCENARIOS: Scenario[] = [
  {
    id: 'sip-needs-bank',
    group: 'SIP',
    title: 'SIP created, bank not linked',
    description: 'A SIP at amount_selected with a verified bank available. Opens on bank select ("Add a bank account" stage).',
    build: () => {
      readyToInvest();
      sip('amount_selected', { bankId: null });
    },
  },
  {
    id: 'sip-bank-linked',
    group: 'SIP',
    title: 'Bank linked, AutoPay not started',
    description: 'SIP at bank_linked with no mandate yet (mandate status 404). Shows "Set up AutoPay".',
    build: () => {
      readyToInvest();
      sip('bank_linked');
    },
  },
  {
    id: 'setup-in-progress',
    group: 'SIP',
    title: 'AutoPay waiting and lumpsum unpaid',
    description: 'A SIP waiting for AutoPay approval (mandate CREATED) and a lumpsum waiting for payment.',
    build: () => {
      readyToInvest();
      addMandate(sip('mandate_pending'), 'CREATED');
      lumpsum('payment_pending', 'PENDING');
    },
  },
  {
    id: 'sip-autopay-approved',
    group: 'SIP',
    title: 'AutoPay approved, consent pending',
    description: 'Mandate APPROVED and the SIP is at consent_pending. The next step is the consent OTP.',
    build: () => {
      readyToInvest();
      addMandate(sip('consent_pending'), 'APPROVED');
    },
  },
  {
    id: 'sip-placing',
    group: 'SIP',
    title: 'Consent given, order still being placed',
    description: 'Consent verified and the order placement outcome is set to pending, so the success screen keeps polling and ends at "Still setting up". Change "Order placement" to placed to release it.',
    build: () => {
      readyToInvest();
      const order = sip('consent_verified', { consentVerified: true });
      order.placeAt = Date.now();
      addMandate(order, 'APPROVED');
      state.outcomes.placement = 'pending';
    },
  },
  {
    id: 'sip-live-first-debit',
    group: 'SIP',
    title: 'SIP live, first debit not yet due',
    description: 'Order placed with nothing debited yet. Home shows the "You\'re all set" card with the first payment date.',
    build: () => {
      readyToInvest();
      const order = sip('order_placed', { consentVerified: true, activatedAt: at(daysAgo(1), '06:00:00.000Z') });
      order.nextInstallmentDate = order.startDate;
      addMandate(order, 'APPROVED');
    },
  },
  {
    id: 'sip-failed',
    group: 'SIP',
    title: 'SIP placement failed',
    description: 'The fund house rejected the SIP after consent (order_failed, orderState under_review). The app shows the failure screen and "Start a new SIP".',
    build: () => {
      readyToInvest();
      addMandate(sip('order_failed', { consentVerified: true }), 'APPROVED');
    },
  },
  {
    id: 'sip-cancelled-by-user',
    group: 'SIP',
    title: 'SIP stopped by the user',
    description: 'A SIP with two allotted installments that the user stopped (cancellation source user). It stays listed because it holds money.',
    build: () => cancelledSip('user'),
  },
  {
    id: 'sip-cancelled-by-bank',
    group: 'SIP',
    title: 'SIP stopped because AutoPay was cancelled',
    description: 'The bank cancelled the mandate of a live SIP (cancellation source bank). Home shows "Not collecting".',
    build: () => cancelledSip('bank'),
  },
  {
    id: 'daily-sip-live',
    group: 'SIP',
    title: 'Daily SIP with investments',
    description: 'A ₹251 daily SIP with five allotted debits and today\'s debit still getting invested.',
    build: () => {
      readyToInvest();
      const start = daysAgo(8);
      const order = addOrder({
        fundId: SIP_FUND,
        amount: 251,
        systematic: true,
        frequency: 'daily',
        status: 'order_placed',
        consentVerified: true,
        startDate: start,
        goal: 'Travel',
        createdAt: at(daysAgo(9)),
        activatedAt: at(daysAgo(9), '06:00:00.000Z'),
        nextInstallmentDate: addDays(istDay(), 1),
      });
      addMandate(order, 'APPROVED');
      [8, 7, 6, 5, 4].forEach((d, i) => investedPurchase(order, daysAgo(d), 23.2 + i * 0.1, '91234569/01'));
      paidPurchase(order, daysAgo(1));
    },
  },
  {
    id: 'sip-installment-failed',
    group: 'SIP',
    title: 'Latest SIP installment failed',
    description: 'A live SIP whose latest debit failed for low balance. History shows a failed row with "Not enough balance in your bank".',
    build: () => {
      readyToInvest();
      const order = liveMonthlySip([22.4, 23.1], false);
      addPurchase(order, {
        state: 'failed',
        scheduledOn: sipDay(),
        createdAt: at(sipDay()),
        failureReason: 'Not enough balance in your bank',
      });
    },
  },
  {
    id: 'lumpsum-payment-pending',
    group: 'Lumpsum',
    title: 'Lumpsum waiting for payment',
    description: 'Consent done, order at payment_pending, payment PENDING. The payment screen offers "Open payment page".',
    build: () => {
      readyToInvest();
      lumpsum('payment_pending', 'PENDING');
    },
  },
  {
    id: 'lumpsum-payment-in-progress',
    group: 'Lumpsum',
    title: 'Lumpsum payment in progress',
    description: 'Payment INITIATED at the bank. The payment screen waits; new payment links are refused until "Bank confirms in-progress payments".',
    build: () => {
      readyToInvest();
      lumpsum('payment_pending', 'INITIATED');
    },
  },
  {
    id: 'lumpsum-payment-failed',
    group: 'Lumpsum',
    title: 'Lumpsum payment failed',
    description: 'The last payment FAILED and the order is still payable. The payment screen offers a retry with a new link; history shows a failed row.',
    build: () => {
      readyToInvest();
      lumpsum('payment_pending', 'FAILED');
    },
  },
  {
    id: 'lumpsum-order-failed',
    group: 'Lumpsum',
    title: 'Lumpsum order failed',
    description: 'The fund house rejected the lumpsum (order_failed). The order can be discarded.',
    build: () => {
      readyToInvest();
      lumpsum('order_failed', null);
    },
  },
  {
    id: 'lumpsum-getting-invested',
    group: 'Lumpsum',
    title: 'Lumpsum paid, units not yet allotted',
    description: 'Payment SUCCESS today and the order is placed; the money is getting invested until "Allot units".',
    build: () => {
      readyToInvest();
      lumpsum('order_placed', 'SUCCESS');
    },
  },
];
