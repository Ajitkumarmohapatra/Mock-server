import { emptyState, setState, state, type MockState } from '../state/store.ts';
import { INVESTING_SCENARIOS } from './investing.ts';
import { ONBOARDING_SCENARIOS } from './onboarding.ts';
import { PORTFOLIO_SCENARIOS } from './portfolio.ts';

export interface Scenario {
  id: string;
  group: string;
  title: string;
  description: string;
  build: () => void;
}

export const SCENARIOS: Scenario[] = [...ONBOARDING_SCENARIOS, ...INVESTING_SCENARIOS, ...PORTFOLIO_SCENARIOS];

export function resetScenario(id: string): MockState {
  const scenario = SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
  setState(emptyState(scenario.id));
  scenario.build();
  return state;
}
