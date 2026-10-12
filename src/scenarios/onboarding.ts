import { addDays, istDay } from '../state/dates.ts';
import { state, type KycStage } from '../state/store.ts';
import { addBank, addMandate, addOrder, completeProfile, panVerifiedProfile, readyToInvest, SIP_FUND } from './helpers.ts';
import type { Scenario } from './index.ts';

function draftSip(): void {
  addOrder({ fundId: SIP_FUND, amount: 2500, systematic: true, status: 'amount_selected', bankId: null, startDate: addDays(istDay(), 5) });
}

function sipAwaitingConsent(): void {
  const sip = addOrder({ fundId: SIP_FUND, amount: 2500, systematic: true, status: 'consent_pending', startDate: addDays(istDay(), 5) });
  addMandate(sip, 'APPROVED');
}

function kycAt(stage: KycStage, hasSignature: boolean): void {
  completeProfile(state.user);
  addBank('VERIFIED');
  sipAwaitingConsent();
  state.kyc.stage = stage;
  state.kyc.hasSignature = hasSignature;
  state.kyc.stageAt = Date.now();
}

function bankOnly(bank: () => void): void {
  readyToInvest();
  state.banks = [];
  bank();
  draftSip();
}

export const ONBOARDING_SCENARIOS: Scenario[] = [
  {
    id: 'new-user',
    group: 'Sign-up & profile',
    title: 'New user, empty profile',
    description: 'Any mobile number logs in as a brand-new user (status initiated, no name, no PAN). Welcome story, then SIP amount, then PAN.',
    build: () => undefined,
  },
  {
    id: 'new-user-prefilled',
    group: 'Sign-up & profile',
    title: 'New user, details auto-filled at signup',
    description: 'Name, date of birth and PAN were filled in automatically after signup; email is present but not verified. No welcome story; after SIP amount the app asks for email.',
    build: () => {
      panVerifiedProfile(state.user);
      state.user.isEmailVerified = false;
    },
  },
  {
    id: 'returning-no-pan',
    group: 'Sign-up & profile',
    title: 'Returning user, only mobile verified',
    description: 'Existing user with a name but no verified PAN and no orders. Opens on SIP amount, then the PAN step.',
    build: () => {
      Object.assign(state.user, { firstName: 'Riya', lastName: 'Sharma', status: 'basic_details_submitted' });
    },
  },
  {
    id: 'order-pan-pending',
    group: 'Sign-up & profile',
    title: 'SIP started, PAN not verified',
    description: 'A SIP was created but PAN was never verified. The app resumes at the PAN step.',
    build: () => {
      Object.assign(state.user, { firstName: 'Riya', lastName: 'Sharma', status: 'basic_details_submitted' });
      draftSip();
    },
  },
  {
    id: 'pan-verified-no-name',
    group: 'Sign-up & profile',
    title: 'PAN verified but name missing',
    description: 'PAN is verified but the profile has no first name. The PAN screen opens in complete-name mode.',
    build: () => {
      panVerifiedProfile(state.user);
      Object.assign(state.user, { firstName: null, lastName: null });
      draftSip();
    },
  },
  {
    id: 'email-not-verified',
    group: 'Sign-up & profile',
    title: 'PAN done, email not verified',
    description: 'PAN and name are done, email is missing. The app resumes at the email step (email OTP or Google).',
    build: () => {
      panVerifiedProfile(state.user);
      Object.assign(state.user, { email: null, isEmailVerified: false });
      draftSip();
    },
  },
  {
    id: 'no-bank',
    group: 'Sign-up & profile',
    title: 'Profile done, no bank account',
    description: 'PAN and email verified, a SIP exists, no bank account. The app resumes at bank add (UPI fetch or manual).',
    build: () => {
      panVerifiedProfile(state.user);
      draftSip();
    },
  },
  {
    id: 'pan-verified-needs-kyc',
    group: 'Sign-up & profile',
    title: 'PAN verified, KYC and details needed',
    description: 'Name, PAN and email verified. No bank, no orders, KYC not started and wealth details missing. Full first-SIP journey.',
    build: () => panVerifiedProfile(state.user),
  },
  {
    id: 'kyc-missing-details',
    group: 'KYC',
    title: 'Wealth details missing',
    description: 'PAN verified with gender and DOB only; marital status, income, occupation, source of wealth, PEP, address and father name missing. Readiness goes to the compliance and personal-details screens.',
    build: () => {
      panVerifiedProfile(state.user);
      state.user.gender = 'female';
      addBank('VERIFIED');
      sipAwaitingConsent();
    },
  },
  {
    id: 'kyc-under-review',
    group: 'KYC',
    title: 'KYC form under eligibility review',
    description: 'KYC status is KYC_UNDER_REVIEW (processing screen). After the background delay it moves to signature upload.',
    build: () => kycAt('under_review', false),
  },
  {
    id: 'kyc-signature-needed',
    group: 'KYC',
    title: 'KYC needs a signature',
    description: 'KYC form exists; next step SIGNATURE_UPLOAD. The DigiLocker screen pushes the signature screen.',
    build: () => kycAt('signature', false),
  },
  {
    id: 'kyc-digilocker-pending',
    group: 'KYC',
    title: 'DigiLocker pending',
    description: 'Signature done; next step DIGILOCKER_REDIRECT. The app polls while the mock completes DigiLocker after the delay (set KYC outcome to pending to hold it here).',
    build: () => kycAt('digilocker', true),
  },
  {
    id: 'kyc-esign-pending',
    group: 'KYC',
    title: 'e-sign pending',
    description: 'DigiLocker done; next step ESIGN_REDIRECT. The mock finishes e-sign after the delay using the KYC outcome.',
    build: () => kycAt('esign', true),
  },
  {
    id: 'kyc-submitted-order-held',
    group: 'KYC',
    title: 'KYC submitted, order held',
    description: 'KYC e-signed and waiting for the registry. A consented SIP is held until KYC is approved (use the "Approve KYC" event).',
    build: () => {
      readyToInvest();
      state.kyc.stage = 'submitted';
      const sip = addOrder({
        fundId: SIP_FUND,
        amount: 1000,
        systematic: true,
        status: 'awaiting_kyc_approval',
        consentVerified: true,
        startDate: addDays(istDay(), 7),
      });
      addMandate(sip, 'APPROVED');
    },
  },
  {
    id: 'kyc-registry',
    group: 'KYC',
    title: 'KYC already with the registry',
    description: 'KYC is under process at the registry (alreadyDone, not verified). The app goes to consent; the order is held until "Approve KYC".',
    build: () => kycAt('registry', true),
  },
  {
    id: 'kyc-failed',
    group: 'KYC',
    title: 'KYC failed',
    description: 'The next KYC read returns KYC_FAILED ("Retry KYC"); after that it returns START_KYC, as core-server does.',
    build: () => kycAt('failed', true),
  },
  {
    id: 'kyc-ineligible',
    group: 'KYC',
    title: 'KYC cannot be started',
    description: 'Complete profile but the KYC registry blocks this PAN (KYC_INELIGIBLE). The app shows the contact-support state.',
    build: () => {
      completeProfile(state.user);
      state.kyc.stage = 'ineligible';
    },
  },
  {
    id: 'bank-issues',
    group: 'Bank accounts',
    title: 'Name mismatch and a pending account',
    description: 'One UPI-fetched account failed name match (shows the name at bank, add-only) and one is still verifying. A new SIP is waiting for a bank.',
    build: () =>
      bankOnly(() => {
        addBank('PENDING', {
          accountNumber: '918020012345678',
          bankName: 'Axis Bank',
          ifscCode: 'UTIB0000123',
          remarks: 'Pre-verification timed out — awaiting FP completion',
        });
        addBank('FAILED', {
          accountType: 'savings',
          accountHolderName: 'SAMPLE TRADERS',
          nameAtBank: 'SAMPLE TRADERS',
          remarks: 'name_match_low_confidence',
        });
      }),
  },
  {
    id: 'bank-rejected',
    group: 'Bank accounts',
    title: 'Bank rejected the account',
    description: 'The only account failed with BANK_REJECTED (closed or wrong details). Edit and add are both offered.',
    build: () => bankOnly(() => addBank('FAILED', { remarks: 'account_closed' })),
  },
  {
    id: 'bank-attempts-exceeded',
    group: 'Bank accounts',
    title: 'Verification attempts exceeded',
    description: 'The only account failed with ATTEMPTS_EXCEEDED. Only "add a different account" is offered.',
    build: () => bankOnly(() => addBank('FAILED', { remarks: 'verification attempts exceeded' })),
  },
  {
    id: 'bank-not-initiated',
    group: 'Bank accounts',
    title: 'Verification never started',
    description: 'An account exists but verification never started (NOT_INITIATED). Bank select shows it as not started.',
    build: () => bankOnly(() => addBank('NOT_INITIATED')),
  },
];
