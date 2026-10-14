import type { Endpoint, Flow, ResourceType } from './types.ts';
import { authFlow } from './auth.ts';
import { cleverTapFlow } from './clevertap.ts';
import { decentroFlow } from './decentro.ts';
import { ifscFlow } from './ifsc.ts';
import { kycFormsFlow } from './kyc-forms.ts';
import { lookupFlow } from './lookups.ts';
import { mandatesFlow } from './mandates.ts';
import { onboardingFlow } from './onboarding.ts';
import { paymentsFlow } from './payments.ts';
import { plansFlow } from './plans.ts';
import { preVerificationFlow } from './pre-verification.ts';
import { purchasesFlow } from './purchases.ts';
import { redemptionsFlow } from './redemptions.ts';
import { reportsFlow } from './reports.ts';
import { schemesFlow } from './schemes.ts';

export const flows: Flow[] = [authFlow, preVerificationFlow, onboardingFlow, lookupFlow, kycFormsFlow, schemesFlow, mandatesFlow, purchasesFlow, paymentsFlow, plansFlow, redemptionsFlow, reportsFlow, decentroFlow, ifscFlow, cleverTapFlow];

export const endpoints: Endpoint[] = flows.flatMap((flow) => flow.endpoints);

export const resourceTypes = new Map<string, ResourceType>(
  flows.flatMap((flow) => flow.resources).map((resource) => [resource.type, resource]),
);

export function findEndpoint(id: string): Endpoint | undefined {
  return endpoints.find((endpoint) => endpoint.id === id);
}
