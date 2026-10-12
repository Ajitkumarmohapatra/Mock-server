export interface AmountLimit {
  minAmount: number;
  maxAmount: number;
  amountOptions?: number[];
  recommendedAmount?: number;
  allowedDates?: number[];
  additionalInvestment?: { minAmount: number; maxAmount: number };
}

export interface InvestmentLimits {
  lumpsum?: AmountLimit;
  sip?: { daily?: AmountLimit; monthly?: AmountLimit };
  withdrawal?: AmountLimit;
}

export interface Fund {
  fundId: string;
  schemeName: string;
  fundName: string;
  name: string;
  alias: string | null;
  amc: string;
  isin: string;
  nav: number;
  navDate: string;
  investmentLimits: InvestmentLimits;
  allocation: Record<string, number> | null;
  details: Record<string, unknown> | null;
}

const ALL_DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

export const FUNDS: Fund[] = [
  {
    fundId: 'FND10000001',
    schemeName: 'SAMPLE MULTI ASSET FUND - DIRECT PLAN - GROWTH',
    fundName: 'Sample Mutual Fund',
    name: 'Sample Multi Asset Fund',
    alias: 'Smart Basket',
    amc: 'Sample AMC',
    isin: 'INF000TEST01',
    nav: 24.5631,
    navDate: '2026-10-09',
    investmentLimits: {
      lumpsum: {
        minAmount: 100,
        maxAmount: 999999999,
        amountOptions: [1000, 2500, 5000],
        recommendedAmount: 2500,
        additionalInvestment: { minAmount: 100, maxAmount: 999999999 },
      },
      sip: {
        daily: { minAmount: 100, maxAmount: 999999999, amountOptions: [101, 251, 501], recommendedAmount: 251 },
        monthly: {
          minAmount: 500,
          maxAmount: 999999999,
          allowedDates: ALL_DAYS,
          amountOptions: [1000, 2500, 5000],
          recommendedAmount: 2500,
        },
      },
      withdrawal: { minAmount: 100, maxAmount: 999999999 },
    },
    allocation: { equity: 65, fd: 25, gold: 10 },
    details: {
      summary: {
        title: 'Equity, debt and gold in one fund',
        category: 'Hybrid',
        riskProfile: 'Aggressive',
        returns: '~14%',
        returnsSuffix: 'p.a.* expected',
      },
      about: 'A sample multi asset fund that blends equity growth with debt stability and gold.',
      manager: { name: 'A. Sample', bio: '20+ yrs · Sample AMC', yearsExp: 20 },
      stats: [
        { label: 'Fund size', value: '₹12,345 Cr' },
        { label: 'Expense ratio', value: '0.65%' },
      ],
      allocation: { equityPercent: 65, debtPercent: 25 },
      holdings: [
        { name: 'Example Industries Ltd', percent: '8.2%' },
        { name: 'Sample Bank Ltd', percent: '6.1%' },
        { name: 'Demo Gold ETF', percent: '5.4%' },
      ],
      details: [
        { label: 'Fund house', value: 'Sample AMC' },
        { label: '3 yr return', value: '15.2%' },
      ],
    },
  },
  {
    fundId: 'FND10000002',
    schemeName: 'SAMPLE LIQUID FUND - DIRECT PLAN - GROWTH',
    fundName: 'Sample Mutual Fund',
    name: 'Sample Liquid Fund',
    alias: null,
    amc: 'Sample AMC',
    isin: 'INF000TEST02',
    nav: 1052.3418,
    navDate: '2026-10-09',
    investmentLimits: {
      lumpsum: {
        minAmount: 500,
        maxAmount: 0,
        amountOptions: [1000, 2500, 5000],
        recommendedAmount: 2500,
        additionalInvestment: { minAmount: 500, maxAmount: 0 },
      },
      sip: {
        monthly: { minAmount: 500, maxAmount: 0, amountOptions: [1000, 2500, 5000], recommendedAmount: 2500 },
      },
    },
    allocation: null,
    details: null,
  },
  {
    fundId: 'FND10000003',
    schemeName: 'SAMPLE ELSS TAX SAVER FUND - DIRECT PLAN - GROWTH',
    fundName: 'Sample Mutual Fund',
    name: 'Sample ELSS Tax Saver Fund',
    alias: 'Tax Saver',
    amc: 'Sample AMC',
    isin: 'INF000TEST03',
    nav: 58.1204,
    navDate: '2026-10-09',
    investmentLimits: {
      lumpsum: {
        minAmount: 500,
        maxAmount: 999999999,
        amountOptions: [1000, 2500, 5000],
        recommendedAmount: 2500,
        additionalInvestment: { minAmount: 500, maxAmount: 999999999 },
      },
      sip: {
        monthly: {
          minAmount: 500,
          maxAmount: 999999999,
          allowedDates: ALL_DAYS,
          amountOptions: [1000, 2500, 5000],
          recommendedAmount: 2500,
        },
      },
      withdrawal: { minAmount: 500, maxAmount: 999999999 },
    },
    allocation: { equity: 95, fd: 5 },
    details: {
      summary: {
        title: 'Save tax while you invest',
        category: 'ELSS',
        riskProfile: 'Very High',
        returns: '~12%',
        returnsSuffix: 'p.a.* expected',
      },
      about: 'A sample tax saver fund with a 3 year lock-in on every investment.',
      stats: [{ label: 'Lock-in', value: '3 years' }],
      allocation: { equityPercent: 95, debtPercent: 5 },
      details: [{ label: 'Fund house', value: 'Sample AMC' }],
    },
  },
];

export function fundById(fundId: string): Fund | undefined {
  return FUNDS.find((f) => f.fundId === fundId);
}

export function fundByIsin(isin: string): Fund | undefined {
  return FUNDS.find((f) => f.isin === isin);
}

const IFSC_BANKS: Record<string, string> = {
  HDFC: 'HDFC Bank',
  ICIC: 'ICICI Bank',
  SBIN: 'State Bank of India',
  UTIB: 'Axis Bank',
  KKBK: 'Kotak Mahindra Bank',
  PUNB: 'Punjab National Bank',
  BARB: 'Bank of Baroda',
  CNRB: 'Canara Bank',
  UBIN: 'Union Bank of India',
  IDIB: 'Indian Bank',
  YESB: 'Yes Bank',
  INDB: 'IndusInd Bank',
  IDFB: 'IDFC First Bank',
  FDRL: 'Federal Bank',
};

export const IFSC_NOT_FOUND = { statusCode: 404, message: 'Unable to find IFSC details' };

export function ifscDetails(ifsc: string): { bankName: string; branchName: string; micrCode: string | null } | null {
  const code = ifsc.trim().toUpperCase();
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) return null;
  const bankName = IFSC_BANKS[code.slice(0, 4)];
  return bankName ? { bankName, branchName: 'MOCK BRANCH', micrCode: null } : null;
}
