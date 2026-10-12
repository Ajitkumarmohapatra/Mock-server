import { moveMarket } from '../state/advance.ts';
import { addBusinessDays, addDays, istDay } from '../state/dates.ts';
import { state } from '../state/store.ts';
import {
  activeInvestor,
  addMandate,
  addNominee,
  addOrder,
  addWithdrawal,
  at,
  daysAgo,
  ELSS_FUND,
  investedLumpsum,
  investedPurchase,
  readyToInvest,
  SIP_FUND,
  type PartSpec,
} from './helpers.ts';
import type { Scenario } from './index.ts';

const SIP_FOLIO = '91234567/01';

function withdrawing(parts: Omit<PartSpec, 'folioNumber'>[], hoursAgo: number, tradeDay?: string): void {
  activeInvestor();
  addWithdrawal(
    state.orders[0].id,
    parts.map((p) => ({ ...p, folioNumber: SIP_FOLIO })),
    hoursAgo,
    tradeDay,
  );
}

export const PORTFOLIO_SCENARIOS: Scenario[] = [
  {
    id: 'ready-to-invest',
    group: 'Portfolio',
    title: 'KYC verified, nothing invested',
    description: 'Complete profile, KYC verified, one verified bank, no investments. Empty dashboard; fast path to SIP or lumpsum.',
    build: readyToInvest,
  },
  {
    id: 'active-investor',
    group: 'Portfolio',
    title: 'Active investor (gains)',
    description: 'Monthly SIP with 4 allotted installments and 1 getting invested, a lumpsum, other holdings and one nominee.',
    build: activeInvestor,
  },
  {
    id: 'investor-in-loss',
    group: 'Portfolio',
    title: 'Active investor (losses)',
    description: 'Same as the active investor, but fund NAVs are 12% lower so returns are negative.',
    build: () => {
      activeInvestor();
      moveMarket(-12);
    },
  },
  {
    id: 'locked-in-units',
    group: 'Portfolio',
    title: 'Tax saver units under lock-in',
    description: 'An ELSS SIP whose units are all locked plus a liquid lumpsum. Holdings show the full value, while the summary and withdrawable amounts exclude locked units.',
    build: () => {
      readyToInvest();
      const start = daysAgo(90);
      const elss = addOrder({
        fundId: ELSS_FUND,
        amount: 2000,
        systematic: true,
        status: 'order_placed',
        consentVerified: true,
        startDate: start,
        goal: 'Tax saving',
        createdAt: at(daysAgo(95)),
        activatedAt: at(daysAgo(95), '06:00:00.000Z'),
        nextInstallmentDate: addDays(istDay(), 5),
      });
      addMandate(elss, 'APPROVED');
      [90, 60, 30].forEach((d, i) => investedPurchase(elss, daysAgo(d), 55.2 + i, '71234567/01', true));
      investedLumpsum();
    },
  },
  {
    id: 'nominees-three',
    group: 'Portfolio',
    title: 'Three nominees',
    description: 'Active investor with the maximum three nominees (50/30/20). Adding a fourth gives the "up to 3 nominees" error.',
    build: () => {
      activeInvestor();
      state.nominees = [];
      addNominee('Asha Sharma', 'mother', 50, '1965-07-01');
      addNominee('Anil Sharma', 'father', 30, '1962-02-11');
      addNominee('Rohan Sharma', 'brother', 20, '1998-09-23');
    },
  },
  {
    id: 'withdrawal-in-progress',
    group: 'Withdrawals',
    title: 'One in progress, one paid out',
    description: 'A ₹1,000 withdrawal placed an hour ago and a ₹1,500 one paid out recently.',
    build: () => {
      activeInvestor();
      const sip = state.orders[0].id;
      addWithdrawal(sip, [{ folioNumber: SIP_FOLIO, amount: 1500, phase: 'paid_out' }], 26);
      addWithdrawal(sip, [{ folioNumber: SIP_FOLIO, amount: 1000, phase: 'placed' }], 1);
    },
  },
  {
    id: 'withdrawal-queued',
    group: 'Withdrawals',
    title: 'Withdrawal queued for the next business day',
    description: 'Placed after the 15:00 cut-off, so it goes to the fund house on the next business day ("Goes to the fund house on …").',
    build: () => withdrawing([{ amount: 1000, phase: 'placed' }], 1, addBusinessDays(istDay(), 1)),
  },
  {
    id: 'withdrawal-processing',
    group: 'Withdrawals',
    title: 'Withdrawal processing at the fund house',
    description: 'Sent to the fund house and processing (status Processing, "You will get money by …").',
    build: () => withdrawing([{ amount: 1200, phase: 'processing' }], 26),
  },
  {
    id: 'withdrawal-late',
    group: 'Withdrawals',
    title: 'Withdrawal taking longer than usual',
    description: 'Still processing past the usual payout day (isLate), so the headline and timeline switch to the latest expected date.',
    build: () => withdrawing([{ amount: 1200, phase: 'processing' }], 240),
  },
  {
    id: 'withdrawal-partly-paid',
    group: 'Withdrawals',
    title: 'Withdrawal partly paid out',
    description: 'Two folios: one part paid out, the other not accepted ("₹1,000 paid out, ₹500 not accepted").',
    build: () => {
      activeInvestor();
      state.folios.push({ folioNumber: '91234567/02', orderId: state.orders[0].id, fundId: SIP_FUND, units: 40, invested: 900, lockedUnits: 0 });
      addWithdrawal(
        state.orders[0].id,
        [
          { folioNumber: SIP_FOLIO, amount: 1000, phase: 'paid_out' },
          { folioNumber: '91234567/02', amount: 500, phase: 'not_accepted' },
        ],
        30,
      );
    },
  },
  {
    id: 'withdrawal-not-accepted',
    group: 'Withdrawals',
    title: 'Withdrawal not accepted',
    description: 'The fund house did not accept the withdrawal; nothing was sold and the money stays invested.',
    build: () => withdrawing([{ amount: 1500, phase: 'not_accepted' }], 26),
  },
  {
    id: 'withdrawal-reversed',
    group: 'Withdrawals',
    title: 'Withdrawal reversed',
    description: 'A withdrawal that was reversed by the fund house (status Reversed).',
    build: () => withdrawing([{ amount: 1200, phase: 'reversed' }], 26),
  },
];
