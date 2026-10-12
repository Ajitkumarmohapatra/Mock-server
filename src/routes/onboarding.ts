import { Router, type Request, type Response } from 'express';
import { IFSC_NOT_FOUND, ifscDetails } from '../fixtures/funds.ts';
import { bodyOf, fail, invalid } from '../mock/http.ts';
import { scheduleBankVerification } from '../state/advance.ts';
import { nextId, state, type BankAccount, type Nominee } from '../state/store.ts';
import { fullName, INCOME_SLABS, PAN_RE } from '../state/user.ts';
import { createFlow } from './flows.ts';

export const onboarding = Router();

const ALL_STEPS = ['SIGNATURE_UPLOAD', 'DIGILOCKER_REDIRECT', 'ESIGN_REDIRECT'];
const PENDING_BANK_MESSAGE =
  'We are still verifying this bank account with your bank. This usually takes under a minute, please try again shortly.';
const RELATIONSHIPS = [
  'father',
  'mother',
  'court_appointed_legal_guardian',
  'aunt',
  'brother_in_law',
  'brother',
  'daughter',
  'daughter_in_law',
  'father_in_law',
  'grand_daughter',
  'grand_father',
  'grand_mother',
  'grand_son',
  'mother_in_law',
  'nephew',
  'niece',
  'sister',
  'sister_in_law',
  'son',
  'son_in_law',
  'spouse',
  'uncle',
  'others',
];

const BANK_FAILURES = {
  NAME_MATCH_FAILED: {
    message:
      'We could not confirm this bank account is in your name. Please add a bank account that is in your own name, or ask your bank to update the name on this account.',
    reasons: [
      'The account is in a family member\'s or a business name',
      'It is a joint account and you are not the first holder',
      'Your bank has your name in a different form from your PAN',
    ],
  },
  BANK_REJECTED: {
    message: 'Your bank did not confirm this account. Please check the account details or add a different bank account.',
    reasons: ['The account is inactive or closed', 'The account number or IFSC is wrong'],
  },
  ATTEMPTS_EXCEEDED: {
    message: 'This bank account has been checked too many times and can no longer be verified. Please add a different bank account.',
    reasons: [] as string[],
  },
};

function origin(req: Request): string {
  return `${req.protocol}://${req.get('host')}`;
}

function verified(first: boolean) {
  return first ? { status: 'verified', reason: null, code: null } : { status: 'verified' };
}

onboarding.post('/api/v1/wealth/pre-verification', (req, res) => {
  const raw = bodyOf(req).panNumber;
  if (raw !== undefined && !PAN_RE.test(String(raw).trim().toUpperCase())) {
    return invalid(res, { panNumber: 'panNumber must be a valid PAN number' });
  }
  const user = state.user;
  if (!user.panNumber && raw === undefined) return fail(res, 400, 'PAN number is required');
  const outcome = state.outcomes.preVerification;
  const first = !user.hasInvestmentAccount;
  const bank = state.banks.some((b) => b.status === 'VERIFIED') ? { status: 'verified' } : null;
  const pending = { status: 'pending', reason: 'Pre-verification did not complete' };
  if (outcome === 'downtime') {
    return res.json({ success: false, panVerified: false, pan: pending, name: pending, dob: pending, bank: null, error: 'Failed to submit pre-verification' });
  }
  if (outcome === 'pending') {
    return res.json({
      success: true,
      panVerified: false,
      pan: pending,
      name: pending,
      dob: pending,
      bank: null,
      error: 'PAN verification is taking longer than expected. Please try again in a moment.',
    });
  }
  if (outcome === 'verified') {
    user.isPanVerified = true;
    user.hasInvestmentAccount = true;
    return res.json({ success: true, panVerified: true, pan: verified(first), name: verified(first), dob: verified(first), bank });
  }
  const ok = verified(true);
  const failures = {
    name_mismatch: {
      pan: ok,
      name: { status: 'failed', reason: 'Name does not match', code: 'mismatch' },
      error: 'Name does not match our records. Please check and try again.',
    },
    pan_not_found: {
      pan: { status: 'failed', reason: null, code: 'not_found' },
      name: ok,
      error: 'PAN could not be found. Please check and try again.',
    },
    pan_linked: {
      pan: { status: 'failed', reason: 'PAN already in use', code: 'ALREADY_LINKED' },
      name: ok,
      error: "We couldn't verify your pan. Please check the details and try again.",
    },
  }[outcome];
  res.json({ success: true, panVerified: false, pan: failures.pan, name: failures.name, dob: ok, bank: null, error: failures.error });
});

function kycDone(): boolean {
  return ['verified', 'registry', 'submitted'].includes(state.kyc.stage);
}

function kycBody(fields: Partial<Record<string, unknown>>) {
  return {
    alreadyDone: false,
    kycVerified: false,
    nextStep: 'NONE',
    completedSteps: [] as string[],
    redirectUrl: null as string | null,
    missingFields: [] as string[],
    errorCode: null as string | null,
    message: '',
    ...fields,
  };
}

function kycStatus(req: Request) {
  const kyc = state.kyc;
  switch (kyc.stage) {
    case 'verified':
      return kycBody({ alreadyDone: true, kycVerified: true, completedSteps: ALL_STEPS, message: 'KYC verified' });
    case 'submitted':
      return kycBody({ alreadyDone: true, completedSteps: ALL_STEPS, message: 'KYC already completed or submitted' });
    case 'registry':
      return kycBody({ alreadyDone: true, completedSteps: ALL_STEPS, message: 'KYC is already with the registry' });
    case 'under_review':
      return kycBody({ nextStep: 'KYC_UNDER_REVIEW', message: 'KYC eligibility is being checked' });
    case 'ineligible':
      return kycBody({ errorCode: 'KYC_INELIGIBLE', message: 'KYC cannot be started: kyc_deactivated' });
    case 'failed':
      kyc.stage = 'not_started';
      return kycBody({ errorCode: 'KYC_FAILED', message: 'KYC could not be completed' });
    case 'signature':
      return kycBody({ nextStep: 'SIGNATURE_UPLOAD', message: 'Signature upload required' });
    case 'digilocker':
      return kycBody({
        nextStep: 'DIGILOCKER_REDIRECT',
        completedSteps: ['SIGNATURE_UPLOAD'],
        redirectUrl: `${origin(req)}/__mock/kyc/digilocker`,
        message: 'Identity verification required',
      });
    case 'esign':
      return kycBody({
        nextStep: 'ESIGN_REDIRECT',
        completedSteps: ['SIGNATURE_UPLOAD', 'DIGILOCKER_REDIRECT'],
        redirectUrl: `${origin(req)}/__mock/kyc/esign`,
        message: 'Esign required',
      });
    default:
      return kycBody({ nextStep: 'START_KYC', message: 'KYC required' });
  }
}

function missingKycFields(): string[] {
  const u = state.user;
  const checks: [string, unknown][] = [
    ['panNumber', u.panNumber],
    ['dateOfBirth', u.dateOfBirth],
    ['email', u.email],
    ['mobile', u.mobile],
    ['aadhaarLastFour', u.aadhaarLastFour],
    ['gender', u.gender],
    ['maritalStatus', u.maritalStatus],
    ['incomeSlab', u.incomeSlab],
    ['occupationType', u.occupationType],
    ['pepDetails', u.pepDetails],
  ];
  const missing = checks.filter(([, value]) => !value).map(([name]) => name);
  if (!u.fatherName && !u.spouseName) missing.push('fatherName', 'spouseName');
  return missing;
}

onboarding.get('/api/v1/wealth/kyc/evaluation', (_req, res) => {
  if (!state.user.panNumber) return fail(res, 404, 'Pan number not found');
  res.json({ kycNeeded: !kycDone() });
});

onboarding.get('/api/v1/wealth/additional-details/evaluation', (_req, res) => {
  const u = state.user;
  if (!u.panNumber) return fail(res, 404, 'Pan number not found');
  const missing: string[] = [];
  if (!kycDone() && !u.aadhaarLastFour) missing.push('aadhaar_number');
  if (!u.gender) missing.push('gender');
  if (!u.dateOfBirth) missing.push('date_of_birth');
  if (!u.maritalStatus) missing.push('marital_status');
  if (!u.occupationType) missing.push('occupation_type');
  if (!u.sourceOfWealth) missing.push('source_of_wealth');
  if (!u.incomeSlab || !INCOME_SLABS.includes(u.incomeSlab)) missing.push('income_slab');
  if (!u.addressLine1 || !u.pincode) missing.push('address');
  if (!u.fatherName && !u.spouseName) missing.push('father_name', 'spouse_name');
  res.json({ complete: missing.length === 0, missingFields: missing });
});

onboarding.post('/api/v1/wealth/kyc/initiation', (req, res) => {
  const current = kycStatus(req);
  if (current.nextStep !== 'START_KYC') return res.json(current);
  const missing = missingKycFields();
  if (missing.length) {
    return res.json(kycBody({ errorCode: 'MISSING_REQUIRED_FIELDS', missingFields: missing, message: 'One or more required fields are missing' }));
  }
  const kyc = state.kyc;
  kyc.stage = kyc.hasSignature ? 'digilocker' : 'signature';
  kyc.stageAt = Date.now();
  res.json(kycStatus(req));
});

onboarding.get('/api/v1/wealth/kyc/status', (req, res) => {
  res.json(kycStatus(req));
});

onboarding.post('/api/v1/wealth/kyc/signature', (req, res) => {
  const raw = String(bodyOf(req).signatureBase64 ?? '').replace(/\s/g, '');
  if (!raw) return fail(res, 400, 'Signature image is required');
  if (!/^(?:data:image\/(?:png|jpe?g);base64,)?[A-Za-z0-9+/]+={0,2}$/i.test(raw)) {
    return invalid(res, { signatureBase64: 'signatureBase64 must be a base64 encoded PNG or JPEG image' });
  }
  const data = raw.replace(/^data:image\/[a-z]+;base64,/i, '');
  if (Buffer.from(data, 'base64').length > 5 * 1024 * 1024) return fail(res, 400, 'Signature image must be 5 MB or smaller');
  if (!data.startsWith('iVBORw0KGgo') && !data.startsWith('/9j/')) return fail(res, 400, 'Signature image must be PNG or JPEG');
  const kyc = state.kyc;
  if (!['signature', 'digilocker', 'esign'].includes(kyc.stage)) return fail(res, 404, 'KYC form not found');
  kyc.hasSignature = true;
  if (kyc.stage === 'signature') {
    kyc.stage = 'digilocker';
    kyc.stageAt = Date.now();
  }
  res.json({ message: 'Signature uploaded successfully' });
});

function ageInYears(dob: string): number {
  const birth = new Date(`${dob}T00:00:00.000Z`);
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  if (now.getUTCMonth() < birth.getUTCMonth() || (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age;
}

function validateNominee(n: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  if (typeof n.name !== 'string' || !/^[A-Za-z]+( [A-Za-z]+)*$/.test(n.name) || n.name.length > 40) {
    errors.name = 'name can contain only letters and single spaces';
  }
  if (n.date_of_birth !== null && n.date_of_birth !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(n.date_of_birth))) {
    errors.date_of_birth = 'date_of_birth must be in YYYY-MM-DD format';
  }
  if (n.relationship !== null && n.relationship !== undefined && !RELATIONSHIPS.includes(String(n.relationship))) {
    errors.relationship = `relationship must be one of the following values: ${RELATIONSHIPS.join(', ')}`;
  }
  if (n.pan !== undefined && n.pan !== null && !PAN_RE.test(String(n.pan))) errors.pan = 'pan must be a valid PAN number';
  const share = n.allocation_percentage;
  if (typeof share !== 'number' || !Number.isInteger(share) || share < 1 || share > 100) {
    errors.allocation_percentage = 'allocation_percentage must be an integer between 1 and 100';
  }
  if (n.email_address && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(n.email_address))) errors.email_address = 'email_address must be an email';
  if (n.phone_number && !/^[6-9]\d{9}$/.test(String(n.phone_number))) errors.phone_number = 'phone_number must be a valid mobile number';
  if (n.address && String(n.address).length > 110) errors.address = 'address must be shorter than or equal to 110 characters';
  if (n.pincode && !/^\d{6}$/.test(String(n.pincode))) errors.pincode = 'pincode must be 6 digits';
  return errors;
}

function toNominee(n: Record<string, unknown>, id: string): Nominee {
  return {
    id,
    name: String(n.name),
    date_of_birth: (n.date_of_birth as string | null) ?? null,
    relationship: (n.relationship as string | null) ?? null,
    pan: (n.pan as string | null) ?? null,
    allocation_percentage: Number(n.allocation_percentage),
    email_address: (n.email_address as string | null) ?? null,
    phone_number: (n.phone_number as string | null) ?? null,
    address: (n.address as string | null) ?? null,
    pincode: (n.pincode as string | null) ?? null,
  };
}

function sameNominee(a: Nominee, b: Nominee): boolean {
  return JSON.stringify({ ...a, id: '' }) === JSON.stringify({ ...b, id: '' });
}

onboarding.get('/api/v1/wealth/nominees', (_req, res) => {
  res.json(state.nominees);
});

onboarding.post('/api/v1/wealth/nominees', (req, res) => {
  const list = bodyOf(req).nominees;
  if (!Array.isArray(list)) return invalid(res, { nominees: 'nominees must be an array' });
  if (list.length > 3) return invalid(res, { nominees: 'nominees must contain no more than 3 elements' });
  const itemErrors: Record<string, Record<string, string>> = {};
  list.forEach((item, index) => {
    const errors = validateNominee((item ?? {}) as Record<string, unknown>);
    if (Object.keys(errors).length) itemErrors[String(index)] = errors;
  });
  if (Object.keys(itemErrors).length) {
    res.status(422).json({ status: 422, errors: { nominees: itemErrors } });
    return;
  }
  const items = list as Record<string, unknown>[];
  if (items.length && items.reduce((t, n) => t + Number(n.allocation_percentage), 0) !== 100) {
    return fail(res, 400, 'Nominee shares must add up to 100%');
  }
  const pans = items.map((n) => n.pan).filter(Boolean);
  if (new Set(pans).size !== pans.length) return fail(res, 400, "The same person can't be a nominee twice");
  if (items.some((n) => typeof n.date_of_birth === 'string' && ageInYears(n.date_of_birth) < 18)) {
    return fail(res, 400, 'Every nominee must be 18 or older');
  }
  if (!state.user.hasInvestmentAccount) return fail(res, 404, 'Investment account not found');
  const ids = items.map((n) => n.id).filter(Boolean);
  if (new Set(ids).size !== ids.length) return fail(res, 400, 'A nominee cannot appear twice');
  if (ids.some((id) => !state.nominees.some((n) => n.id === id))) return fail(res, 400, 'Nominee not found');
  const saved: Nominee[] = [];
  for (const item of items) {
    const existing = state.nominees.find((n) => n.id === item.id);
    const candidate = toNominee(item, existing?.id ?? '');
    if (existing && sameNominee(existing, candidate)) {
      saved.push(existing);
      continue;
    }
    if (!candidate.date_of_birth || !candidate.relationship || (candidate.address && !candidate.pincode)) {
      return fail(res, 400, 'New or changed nominees require date of birth, relationship, and a pincode when an address is provided');
    }
    saved.push({ ...candidate, id: nextId('FP_NOM') });
  }
  state.nominees = saved;
  res.json(saved);
});

function failureCode(remarks: string | null): keyof typeof BANK_FAILURES {
  const text = (remarks ?? '').toLowerCase();
  if (/attempt|exceed|limit/.test(text)) return 'ATTEMPTS_EXCEEDED';
  if (/low_confidence|uncertain|mismatch|very_low|zero/.test(text)) return 'NAME_MATCH_FAILED';
  return 'BANK_REJECTED';
}

export function bankVerification(bank: BankAccount) {
  const nameOnPan = fullName(state.user);
  if (bank.status === 'VERIFIED') {
    return { status: 'VERIFIED', failureCode: null, nameOnPan, nameAtBank: null, message: null, reasons: [] };
  }
  if (bank.status === 'FAILED') {
    const code = failureCode(bank.remarks);
    const nameAtBank = code === 'NAME_MATCH_FAILED' && bank.nameAtBank && bank.nameAtBank !== nameOnPan ? bank.nameAtBank : null;
    return { status: 'FAILED', failureCode: code, nameOnPan, nameAtBank, ...BANK_FAILURES[code] };
  }
  return { status: 'PENDING', failureCode: null, nameOnPan, nameAtBank: null, message: PENDING_BANK_MESSAGE, reasons: [] };
}

function maskAccount(accountNumber: string): string {
  return accountNumber.length <= 4 ? '*'.repeat(accountNumber.length) : `${'*'.repeat(accountNumber.length - 5)}${accountNumber.slice(-5)}`;
}

export function sendBankNotVerified(res: Response, bank: BankAccount): void {
  const verification = bankVerification(bank);
  res.status(400).json({ error: 'BANK_ACCOUNT_NOT_VERIFIED', message: verification.message, bankAccountId: bank.id, verification });
}

export function bankJson(bank: BankAccount) {
  return {
    id: bank.id,
    accountNumber: maskAccount(bank.accountNumber),
    bankName: bank.bankName,
    branchName: bank.branchName,
    ifscCode: bank.ifscCode,
    accountType: bank.accountType,
    accountHolderName: bank.accountHolderName,
    isVerified: bank.status === 'VERIFIED',
    verification: bankVerification(bank),
  };
}

function validateBank(b: Record<string, unknown>, partial: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  const has = (key: string) => b[key] !== undefined;
  if ((!partial || has('accountNumber')) && !/^\d{9,18}$/.test(String(b.accountNumber ?? '').trim())) {
    errors.accountNumber = 'accountNumber must be 9-18 digits';
  }
  if ((!partial || has('ifscCode')) && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(b.ifscCode ?? '').trim().toUpperCase())) {
    errors.ifscCode = 'ifscCode must be a valid IFSC code';
  }
  if (!partial && !/^[A-Za-z][A-Za-z ,.&'()-]{1,99}$/.test(String(b.bankName ?? ''))) errors.bankName = 'bankName must be a valid bank name';
  if ((!partial || has('accountHolderName')) && !/^[A-Za-z .'-]{2,100}$/.test(String(b.accountHolderName ?? ''))) {
    errors.accountHolderName = 'accountHolderName must be a valid name';
  }
  if (has('accountType') && !['SAVINGS', 'CURRENT'].includes(String(b.accountType))) {
    errors.accountType = 'accountType must be one of the following values: SAVINGS, CURRENT';
  }
  return errors;
}

function startVerification(bank: BankAccount): void {
  if (state.user.panNumber) scheduleBankVerification(bank);
}

onboarding.get('/api/v1/users/:userId/bank-accounts', (_req, res) => {
  res.json(state.banks.map(bankJson));
});

onboarding.post('/api/v1/users/:userId/bank-accounts', (req, res) => {
  const b = bodyOf(req);
  const errors = validateBank(b, false);
  if (Object.keys(errors).length) return invalid(res, errors);
  const accountNumber = String(b.accountNumber).trim();
  const ifscCode = String(b.ifscCode).trim().toUpperCase();
  const sameNumber = state.banks.find((x) => x.accountNumber === accountNumber);
  if (sameNumber && sameNumber.ifscCode === ifscCode) return void res.status(201).json(bankJson(sameNumber));
  if (sameNumber) return fail(res, 400, 'You have already added this account number. Edit the existing account if the IFSC is wrong.');
  const bank: BankAccount = {
    id: nextId('BNK_DET'),
    accountNumber,
    bankName: String(b.bankName),
    branchName: typeof b.branchName === 'string' ? b.branchName : null,
    ifscCode,
    accountType: typeof b.accountType === 'string' ? b.accountType : 'SAVINGS',
    accountHolderName: String(b.accountHolderName),
    status: 'NOT_INITIATED',
    remarks: null,
    nameAtBank: null,
    updatedAt: null,
    createdAt: new Date().toISOString(),
    resolveAt: null,
  };
  startVerification(bank);
  state.banks.unshift(bank);
  res.status(201).json(bankJson(bank));
});

onboarding.post('/api/v1/users/bank-accounts/:bankAccountId', (req, res) => {
  const bank = state.banks.find((x) => x.id === req.params.bankAccountId);
  if (!bank) return fail(res, 404, 'Bank account not found');
  if (bank.status === 'VERIFIED') return fail(res, 400, 'Bank account is already verified and cannot be edited');
  const b = bodyOf(req);
  const errors = validateBank(b, true);
  if (Object.keys(errors).length) return invalid(res, errors);
  const accountNumber = b.accountNumber !== undefined ? String(b.accountNumber).trim() : bank.accountNumber;
  const ifscCode = b.ifscCode !== undefined ? String(b.ifscCode).trim().toUpperCase() : bank.ifscCode;
  const others = state.banks.filter((x) => x.id !== bank.id);
  if (others.some((x) => x.accountNumber === accountNumber && x.ifscCode === ifscCode)) {
    return fail(res, 400, 'You already have a bank account with these details');
  }
  if (others.some((x) => x.accountNumber === accountNumber)) {
    return fail(res, 400, 'You have already added this account number. Edit the existing account if the IFSC is wrong.');
  }
  if (ifscCode !== bank.ifscCode) {
    const details = ifscDetails(ifscCode);
    if (!details) {
      res.status(404).json(IFSC_NOT_FOUND);
      return;
    }
    bank.bankName = details.bankName;
    bank.branchName = details.branchName;
  }
  bank.accountNumber = accountNumber;
  bank.ifscCode = ifscCode;
  if (typeof b.accountHolderName === 'string') bank.accountHolderName = b.accountHolderName;
  if (typeof b.accountType === 'string') bank.accountType = b.accountType;
  startVerification(bank);
  res.status(201).json(bankJson(bank));
});

onboarding.get('/api/v1/users/bank-accounts/:bankAccountId/verification-status', (req, res) => {
  const bank = state.banks.find((x) => x.id === req.params.bankAccountId);
  if (!bank) return fail(res, 404, 'Bank account not found');
  res.json({ bankAccountId: bank.id, status: bank.status, remarks: bank.remarks, updatedAt: bank.updatedAt });
});

onboarding.post('/api/v1/bank/verification/initiate', (req, res) => {
  const id = nextId('DRPD');
  const txn = {
    id,
    status: 'CREATED' as const,
    createdAt: Date.now(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    bankAccountId: null,
    rowAt: null,
  };
  state.rpd.push(txn);
  res.json({ transactionId: id, status: 'CREATED', verificationLink: createFlow(req, 'rpd', id, null), expiresAt: txn.expiresAt });
});

onboarding.get('/api/v1/bank/verification/status', (_req, res) => {
  const txn = state.rpd.at(-1);
  if (!txn) return fail(res, 404, 'No bank verification found');
  if (txn.status !== 'SUCCESS') return res.json({ transactionId: txn.id, status: txn.status, bankAccount: null });
  const bank = state.banks.find((b) => b.id === txn.bankAccountId);
  const bankAccount = bank
    ? { bankAccountId: bank.id, ...bankVerification(bank) }
    : { bankAccountId: null, status: 'PENDING', failureCode: null, nameOnPan: null, nameAtBank: null, message: PENDING_BANK_MESSAGE, reasons: [] };
  res.json({ transactionId: txn.id, status: txn.status, bankAccount });
});
