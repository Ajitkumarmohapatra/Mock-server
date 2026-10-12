import { addDays, addMonths, allotmentFromDay, istDay, withdrawalDates } from '../state/dates.ts';
import { addToFolio, takeFromFolio } from '../state/money.ts';
import {
  nextHexId,
  nextId,
  state,
  type BankAccount,
  type Mandate,
  type Order,
  type Purchase,
  type User,
  type WithdrawalPhase,
} from '../state/store.ts';

export const SIP_FUND = 'FND10000001';
export const LIQUID_FUND = 'FND10000002';
export const ELSS_FUND = 'FND10000003';

export function at(day: string, time = '05:30:00.000Z'): string {
  return `${day}T${time}`;
}

export function daysAgo(days: number): string {
  return addDays(istDay(), -days);
}

export function completeProfile(user: User): void {
  Object.assign(user, {
    firstName: 'Riya',
    lastName: 'Sharma',
    email: 'riya.sharma@example.com',
    status: 'additional_details_submitted',
    panNumber: 'ABCPE1234F',
    isPanVerified: true,
    isEmailVerified: true,
    dateOfBirth: '1994-03-21T00:00:00.000Z',
    gender: 'female',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    addressLine1: '12 Sample Street',
    district: 'Bengaluru',
    fatherName: 'Anil Sharma',
    maritalStatus: 'Single',
    incomeSlab: 'Rs. 5 Lakhs to Rs. 10 Lakhs',
    occupationType: 'private_sector',
    sourceOfWealth: 'salary',
    pepDetails: 'not_applicable',
    aadhaarLastFour: '1234',
    hasInvestmentAccount: true,
  });
}

export function panVerifiedProfile(user: User): void {
  Object.assign(user, {
    firstName: 'Riya',
    lastName: 'Sharma',
    email: 'riya.sharma@example.com',
    panNumber: 'ABCPE1234F',
    isPanVerified: true,
    isEmailVerified: true,
    dateOfBirth: '1994-03-21T00:00:00.000Z',
    hasInvestmentAccount: true,
  });
}

export function addBank(status: BankAccount['status'], overrides: Partial<BankAccount> = {}): BankAccount {
  const bank: BankAccount = {
    id: nextId('BNK_DET'),
    accountNumber: '50100123454321',
    bankName: 'HDFC Bank',
    branchName: 'MOCK BRANCH',
    ifscCode: 'HDFC0001234',
    accountType: 'SAVINGS',
    accountHolderName: 'Riya Sharma',
    status,
    remarks: status === 'VERIFIED' ? 'Bank account verified via pre-verification' : null,
    nameAtBank: null,
    updatedAt: status === 'NOT_INITIATED' ? null : at(daysAgo(30)),
    createdAt: at(daysAgo(30)),
    resolveAt: null,
    ...overrides,
  };
  state.banks.unshift(bank);
  return bank;
}

export function addOrder(fields: Partial<Order> & Pick<Order, 'fundId' | 'amount' | 'systematic' | 'status'>): Order {
  const order: Order = {
    id: nextId('INV_ORD'),
    frequency: fields.systematic ? 'monthly' : null,
    startDate: null,
    bankId: state.banks[0]?.id ?? null,
    goal: null,
    goalTargetDate: addMonths(istDay(), 60),
    goalTargetAmount: 1000000,
    consentVerified: false,
    createdAt: at(daysAgo(1)),
    activatedAt: null,
    nextInstallmentDate: null,
    firstAllotmentAt: null,
    cancellation: null,
    rating: null,
    ratingComment: null,
    ratedAt: null,
    deleted: false,
    placeAt: null,
    ...fields,
  };
  state.orders.push(order);
  return order;
}

export function addMandate(order: Order, status: Mandate['status'], failureReason: string | null = null): Mandate {
  const mandate: Mandate = { id: nextId('FP_MND'), orderId: order.id, status, failureReason, createdAt: order.createdAt, url: null };
  state.mandates.push(mandate);
  return mandate;
}

export function addPurchase(order: Order, fields: Partial<Purchase> & Pick<Purchase, 'state'>): Purchase {
  const purchase: Purchase = {
    id: nextHexId('mfp_'),
    orderId: order.id,
    amount: order.amount,
    kind: order.systematic ? 'sip' : 'lumpsum',
    scheduledOn: null,
    createdAt: order.createdAt,
    debitedAt: null,
    expectedAllotmentAt: null,
    units: null,
    nav: null,
    investedAt: null,
    failureReason: null,
    ...fields,
  };
  state.purchases.push(purchase);
  return purchase;
}

export function investedPurchase(order: Order, day: string, nav: number, folioNumber: string, lockUnits = false): void {
  const units = Number((order.amount / nav).toFixed(3));
  addPurchase(order, {
    state: 'invested',
    scheduledOn: order.systematic ? day : null,
    createdAt: at(day),
    debitedAt: at(day, '06:00:00.000Z'),
    units,
    nav,
    investedAt: at(addDays(day, 2), '09:30:00.000Z'),
  });
  let folio = state.folios.find((f) => f.folioNumber === folioNumber);
  if (!folio) {
    folio = { folioNumber, orderId: order.id, fundId: order.fundId, units: 0, invested: 0, lockedUnits: 0 };
    state.folios.push(folio);
  }
  addToFolio(folio, units, order.amount);
  if (lockUnits) folio.lockedUnits = Number((folio.lockedUnits + units).toFixed(3));
  order.firstAllotmentAt ??= at(addDays(day, 2), '09:30:00.000Z');
}

export function paidPurchase(order: Order, day: string): void {
  addPurchase(order, {
    state: 'paid',
    scheduledOn: order.systematic ? day : null,
    createdAt: at(day),
    debitedAt: at(day, '06:00:00.000Z'),
    expectedAllotmentAt: allotmentFromDay(day),
  });
}

export function sipDay(): string {
  const yesterday = daysAgo(1);
  return Number(yesterday.slice(8)) > 28 ? `${yesterday.slice(0, 8)}28` : yesterday;
}

export function readyToInvest(): void {
  completeProfile(state.user);
  state.kyc.stage = 'verified';
  state.kyc.hasSignature = true;
  addBank('VERIFIED');
}

export function liveMonthlySip(navs: number[], pendingToday: boolean): Order {
  const lastDebit = sipDay();
  const start = addMonths(lastDebit, -navs.length);
  const sip = addOrder({
    fundId: SIP_FUND,
    amount: 2500,
    systematic: true,
    frequency: 'monthly',
    status: 'order_placed',
    consentVerified: true,
    startDate: start,
    goal: 'Retirement',
    createdAt: at(addDays(start, -5)),
    activatedAt: at(addDays(start, -5), '05:45:00.000Z'),
    nextInstallmentDate: addMonths(lastDebit, 1),
  });
  addMandate(sip, 'APPROVED');
  navs.forEach((nav, i) => investedPurchase(sip, addMonths(start, i), nav, '91234567/01'));
  if (pendingToday) paidPurchase(sip, lastDebit);
  return sip;
}

export function investedLumpsum(): Order {
  const day = daysAgo(60);
  const lumpsum = addOrder({
    fundId: LIQUID_FUND,
    amount: 5000,
    systematic: false,
    status: 'order_placed',
    consentVerified: true,
    goal: 'Emergency fund',
    createdAt: at(day),
    activatedAt: at(day, '05:40:00.000Z'),
  });
  state.payments.push({ id: nextId('FP_PT'), orderId: lumpsum.id, status: 'SUCCESS', checkoutUrl: null, createdAt: Date.parse(at(day)) });
  investedPurchase(lumpsum, day, 1020.15, '91234568/01');
  return lumpsum;
}

export function addNominee(name: string, relationship: string, share: number, dob: string): void {
  state.nominees.push({
    id: nextId('FP_NOM'),
    name,
    date_of_birth: dob,
    relationship,
    pan: null,
    allocation_percentage: share,
    email_address: null,
    phone_number: null,
    address: null,
    pincode: null,
  });
}

export function activeInvestor(): void {
  readyToInvest();
  const sip = liveMonthlySip([21.9, 22.4, 23.1, 23.8], true);
  sip.rating = 5;
  sip.ratedAt = sip.activatedAt;
  investedLumpsum();
  state.folios.push({ folioNumber: '81112222/01', orderId: null, fundId: SIP_FUND, units: 50, invested: 1000, lockedUnits: 0 });
  addNominee('Asha Sharma', 'mother', 100, '1965-07-01');
}

export interface PartSpec {
  folioNumber: string;
  amount: number;
  phase: WithdrawalPhase;
}

export function addWithdrawal(orderId: string | null, parts: PartSpec[], hoursAgo: number, tradeDay?: string): void {
  const created = new Date(Date.now() - hoursAgo * 3_600_000);
  const dates = withdrawalDates(tradeDay ? new Date(`${tradeDay}T04:00:00.000Z`) : created);
  const ended = new Date(Date.now() - 1_800_000).toISOString();
  const submitted = new Date(created.getTime() + 3_600_000).toISOString();
  const first = state.folios.find((f) => f.folioNumber === parts[0].folioNumber);
  state.withdrawals.push({
    id: nextId('WDR'),
    orderId,
    fundId: first?.fundId ?? SIP_FUND,
    status: 'verified',
    createdAt: created.toISOString(),
    ...dates,
    parts: parts.map((spec) => {
      const source = state.folios.find((f) => f.folioNumber === spec.folioNumber);
      const nav = source ? state.navs[source.fundId] : 10;
      const keepsUnits = spec.phase === 'not_accepted' || spec.phase === 'reversed';
      const taken =
        source && !keepsUnits ? takeFromFolio(source, spec.amount, nav) : { units: Number((spec.amount / nav).toFixed(3)), cost: 0 };
      return {
        folioNumber: spec.folioNumber,
        amount: spec.amount,
        phase: spec.phase,
        units: taken.units,
        nav,
        cost: taken.cost,
        submittedAt: spec.phase === 'placed' ? null : submitted,
        endedAt: spec.phase === 'placed' || spec.phase === 'processing' ? null : ended,
      };
    }),
  });
}
