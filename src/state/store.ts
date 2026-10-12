import { FUNDS } from '../fixtures/funds.ts';

export type OrderStatus =
  | 'amount_selected'
  | 'bank_linked'
  | 'mandate_pending'
  | 'consent_pending'
  | 'consent_verified'
  | 'awaiting_kyc_approval'
  | 'payment_pending'
  | 'order_placed'
  | 'order_cancelled'
  | 'order_failed';

export interface User {
  id: string;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  email: string | null;
  status: string;
  mobile: string;
  panNumber: string | null;
  pendingPan: string | null;
  isPanVerified: boolean;
  isMobileVerified: boolean;
  isEmailVerified: boolean;
  dateOfBirth: string | null;
  gender: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  houseNo: string | null;
  addressLine1: string | null;
  district: string | null;
  areaLocality: string | null;
  landmark: string | null;
  fatherName: string | null;
  spouseName: string | null;
  motherName: string | null;
  maritalStatus: string | null;
  qualification: string | null;
  incomeSlab: string | null;
  residenceType: string | null;
  occupation: string | null;
  natureOfBusiness: string | null;
  occupationType: string | null;
  sourceOfWealth: string | null;
  pepDetails: string | null;
  aadhaarLastFour: string | null;
  referralCode: string | null;
  referredBy: string | null;
  hasInvestmentAccount: boolean;
}

export type KycStage =
  | 'not_started'
  | 'signature'
  | 'digilocker'
  | 'esign'
  | 'submitted'
  | 'verified'
  | 'registry'
  | 'under_review'
  | 'failed'
  | 'ineligible';

export interface Kyc {
  stage: KycStage;
  stageAt: number;
  hasSignature: boolean;
}

export type BankStatus = 'NOT_INITIATED' | 'PENDING' | 'VERIFIED' | 'FAILED';

export interface BankAccount {
  id: string;
  accountNumber: string;
  bankName: string;
  branchName: string | null;
  ifscCode: string;
  accountType: string;
  accountHolderName: string | null;
  status: BankStatus;
  remarks: string | null;
  nameAtBank: string | null;
  updatedAt: string | null;
  createdAt: string;
  resolveAt: number | null;
}

export interface RpdTxn {
  id: string;
  status: 'CREATED' | 'SUCCESS' | 'FAILURE' | 'EXPIRED';
  createdAt: number;
  expiresAt: string;
  bankAccountId: string | null;
  rowAt: number | null;
}

export interface Nominee {
  id: string;
  name: string;
  date_of_birth: string | null;
  relationship: string | null;
  pan: string | null;
  allocation_percentage: number;
  email_address: string | null;
  phone_number: string | null;
  address: string | null;
  pincode: string | null;
}

export interface Order {
  id: string;
  fundId: string;
  amount: number;
  frequency: 'monthly' | 'daily' | null;
  systematic: boolean;
  startDate: string | null;
  bankId: string | null;
  goal: string | null;
  goalTargetDate: string;
  goalTargetAmount: number;
  status: OrderStatus;
  consentVerified: boolean;
  createdAt: string;
  activatedAt: string | null;
  nextInstallmentDate: string | null;
  firstAllotmentAt: string | null;
  cancellation: { source: 'user' | 'bank' | 'plan'; at: string; code: string | null } | null;
  rating: number | null;
  ratingComment: string | null;
  ratedAt: string | null;
  deleted: boolean;
  placeAt: number | null;
}

export type MandateStatus = 'CREATED' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface Mandate {
  id: string;
  orderId: string;
  status: MandateStatus;
  failureReason: string | null;
  createdAt: string;
  url: string | null;
}

export type PaymentStatus = 'CREATED' | 'PENDING' | 'INITIATED' | 'APPROVED' | 'SUCCESS' | 'FAILED';

export interface Payment {
  id: string;
  orderId: string;
  status: PaymentStatus;
  checkoutUrl: string | null;
  createdAt: number;
}

export interface Purchase {
  id: string;
  orderId: string;
  amount: number;
  kind: 'sip' | 'lumpsum';
  scheduledOn: string | null;
  createdAt: string;
  debitedAt: string | null;
  state: 'scheduled' | 'paid' | 'invested' | 'failed';
  expectedAllotmentAt: string | null;
  units: number | null;
  nav: number | null;
  investedAt: string | null;
  failureReason: string | null;
}

export interface Folio {
  folioNumber: string;
  orderId: string | null;
  fundId: string;
  units: number;
  invested: number;
  lockedUnits: number;
}

export type WithdrawalPhase = 'placed' | 'processing' | 'paid_out' | 'not_accepted' | 'reversed';

export interface WithdrawalPart {
  folioNumber: string;
  amount: number;
  phase: WithdrawalPhase;
  units: number;
  nav: number;
  cost: number;
  submittedAt: string | null;
  endedAt: string | null;
}

export interface Withdrawal {
  id: string;
  orderId: string | null;
  fundId: string;
  status: 'created' | 'verified';
  createdAt: string;
  tradeDate: string;
  usuallyPaidOutBy: string;
  latestBy: string;
  parts: WithdrawalPart[];
}

export interface Otp {
  requestId: string;
  purpose: 'login' | 'email' | 'sip_consent' | 'redemption';
  recipient: string;
  code: string;
  attempts: number;
  used: boolean;
  expiresAt: number;
  createdAt: number;
  refId: string | null;
}

export type FlowKind = 'payment' | 'mandate' | 'rpd' | 'kyc';

export interface Flow {
  id: string;
  kind: FlowKind;
  refId: string;
  orderId: string | null;
  status: 'open' | 'done';
  outcome: string | null;
}

export const OUTCOME_CHOICES = {
  otpRequest: ['sent', 'rate_limited', 'delivery_failed'],
  panLookup: ['found', 'identity_required', 'pan_in_use', 'attempts_exhausted'],
  panVerify: ['verified', 'name_mismatch', 'dob_mismatch', 'pan_invalid', 'aadhaar_not_linked', 'upstream_error', 'pan_in_use'],
  preVerification: ['verified', 'name_mismatch', 'pan_not_found', 'pan_linked', 'pending', 'downtime'],
  kyc: ['submitted', 'approved', 'failed', 'pending'],
  bankVerification: ['verified', 'name_mismatch', 'bank_rejected', 'attempts_exceeded', 'pending'],
  bankFetch: ['success', 'failure', 'expired', 'pending'],
  mandate: ['approved', 'rejected', 'cancelled', 'pending', 'no_return'],
  placement: ['placed', 'failed', 'pending'],
  payment: ['success', 'failed', 'pending', 'cancelled', 'no_return'],
  googleEmail: ['verified', 'invalid_token', 'email_mismatch', 'email_in_use', 'unavailable'],
} as const;

export type OutcomeKey = keyof typeof OUTCOME_CHOICES;
export type Outcomes = { [K in OutcomeKey]: (typeof OUTCOME_CHOICES)[K][number] };

export function defaultOutcomes(): Outcomes {
  return {
    otpRequest: 'sent',
    panLookup: 'found',
    panVerify: 'verified',
    preVerification: 'verified',
    kyc: 'submitted',
    bankVerification: 'verified',
    bankFetch: 'success',
    mandate: 'approved',
    placement: 'placed',
    payment: 'success',
    googleEmail: 'verified',
  };
}

export interface MockState {
  scenario: string;
  user: User;
  kyc: Kyc;
  banks: BankAccount[];
  rpd: RpdTxn[];
  nominees: Nominee[];
  orders: Order[];
  mandates: Mandate[];
  payments: Payment[];
  purchases: Purchase[];
  folios: Folio[];
  withdrawals: Withdrawal[];
  otps: Otp[];
  flows: Flow[];
  navs: Record<string, number>;
  outcomes: Outcomes;
  delaySeconds: number;
  counters: Record<string, number>;
}

export let state: MockState = emptyState('none');

export function setState(next: MockState): void {
  state = next;
}

export function emptyState(scenario: string): MockState {
  return {
    scenario,
    user: blankUser('USR10000001', '9000000001'),
    kyc: { stage: 'not_started', stageAt: 0, hasSignature: false },
    banks: [],
    rpd: [],
    nominees: [],
    orders: [],
    mandates: [],
    payments: [],
    purchases: [],
    folios: [],
    withdrawals: [],
    otps: [],
    flows: [],
    navs: Object.fromEntries(FUNDS.map((f) => [f.fundId, f.nav])),
    outcomes: defaultOutcomes(),
    delaySeconds: 2,
    counters: { USR: 10000001 },
  };
}

export function blankUser(id: string, mobile: string): User {
  return {
    id,
    firstName: null,
    middleName: null,
    lastName: null,
    email: null,
    status: 'initiated',
    mobile,
    panNumber: null,
    pendingPan: null,
    isPanVerified: false,
    isMobileVerified: true,
    isEmailVerified: false,
    dateOfBirth: null,
    gender: null,
    city: null,
    state: null,
    pincode: null,
    houseNo: null,
    addressLine1: null,
    district: null,
    areaLocality: null,
    landmark: null,
    fatherName: null,
    spouseName: null,
    motherName: null,
    maritalStatus: null,
    qualification: null,
    incomeSlab: null,
    residenceType: null,
    occupation: null,
    natureOfBusiness: null,
    occupationType: null,
    sourceOfWealth: null,
    pepDetails: null,
    aadhaarLastFour: null,
    referralCode: 'MOCK',
    referredBy: null,
    hasInvestmentAccount: false,
  };
}

export function nextId(prefix: string): string {
  const value = (state.counters[prefix] ?? 10000000) + 1;
  state.counters[prefix] = value;
  return `${prefix}${value}`;
}

export function nextUuid(): string {
  const value = (state.counters.uuid ?? 0) + 1;
  state.counters.uuid = value;
  return `00000000-0000-4000-8000-${value.toString(16).padStart(12, '0')}`;
}

export function nextHexId(prefix: 'mfp_' | 'mfr_'): string {
  const value = (state.counters[prefix] ?? 0) + 1;
  state.counters[prefix] = value;
  return `${prefix}${value.toString(16).padStart(32, '0')}`;
}

export function delayMs(): number {
  return state.delaySeconds * 1000;
}

export function liveOrders(): Order[] {
  return state.orders.filter((o) => !o.deleted);
}

export function findOrder(id: string): Order | undefined {
  return state.orders.find((o) => o.id === id && !o.deleted);
}

export function navOf(fundId: string): number {
  return state.navs[fundId] ?? 10;
}
