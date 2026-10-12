import type { User } from './store.ts';

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export const INCOME_SLABS = ['Upto Rs. 5 Lakhs', 'Rs. 5 Lakhs to Rs. 10 Lakhs', 'Rs. 10 Lakhs to Rs. 25 Lakhs', 'Above Rs. 25 Lakhs'];

const SALARIED = new Set(['private_sector', 'public_sector', 'government_sector']);
const SELF_EMPLOYED = new Set(['business', 'professional']);

export function fullName(user: User): string | null {
  return [user.firstName, user.middleName, user.lastName].filter(Boolean).join(' ') || null;
}

export function maskMobile(mobile: string): string {
  return mobile.length > 4 ? `${mobile.slice(0, 2)}******${mobile.slice(-2)}` : mobile;
}

export function maskPan(pan: string | null): string | null {
  return pan ? `${pan.slice(0, 2)}******${pan.slice(-2)}` : null;
}

export function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const [local, domain] = email.split('@');
  return local.length <= 6 ? `*@${domain}` : `${local.slice(0, 3)}******${local.slice(-3)}@${domain}`;
}

function derivedOccupation(user: User): string | null {
  if (user.occupation) return user.occupation;
  if (user.occupationType && SALARIED.has(user.occupationType)) return 'Salaried';
  if (user.occupationType && SELF_EMPLOYED.has(user.occupationType)) return 'Self-Employed';
  return null;
}

export function userJson(user: User, deriveOccupation = true) {
  return {
    id: user.id,
    firstName: user.firstName,
    middleName: user.middleName,
    lastName: user.lastName,
    email: user.email,
    status: user.status,
    portfolioHoldingsStatus: 'not_fetched',
    portfolioHoldingsLastFetchedAt: null,
    mobile: maskMobile(user.mobile),
    panNumber: maskPan(user.panNumber),
    isPanVerified: user.isPanVerified,
    isMobileVerified: user.isMobileVerified,
    isEmailVerified: user.isEmailVerified,
    dateOfBirth: user.dateOfBirth,
    gender: user.gender,
    city: user.city,
    state: user.state,
    pincode: user.pincode,
    houseNo: user.houseNo,
    addressLine1: user.addressLine1,
    district: user.district,
    areaLocality: user.areaLocality,
    landmark: user.landmark,
    regularKycStatus: 'pending',
    vcipKycStatus: 'pending',
    regularKycVerifiedAt: null,
    vcipKycVerifiedAt: null,
    fatherName: user.fatherName,
    spouseName: user.spouseName,
    motherName: user.motherName,
    maritalStatus: user.maritalStatus,
    qualification: user.qualification,
    incomeSlab: user.incomeSlab,
    residenceType: user.residenceType,
    occupation: deriveOccupation ? derivedOccupation(user) : user.occupation,
    natureOfBusiness: user.natureOfBusiness,
    occupationType: user.occupationType,
    sourceOfWealth: user.sourceOfWealth,
    pepDetails: user.pepDetails,
    residentialStatus: null,
    referralCode: user.referralCode,
    referredBy: user.referredBy,
    lender: null,
  };
}

export function loginUserJson(user: User) {
  return {
    id: user.id,
    firstName: user.firstName,
    middleName: user.middleName,
    lastName: user.lastName,
    email: maskEmail(user.email),
    mobile: maskMobile(user.mobile),
    status: user.status,
    referralCode: user.referralCode,
  };
}
