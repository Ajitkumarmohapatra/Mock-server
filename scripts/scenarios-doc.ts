import { writeFileSync } from 'node:fs';
import { SCENARIOS } from '../src/scenarios/index.ts';
import { API_VARIANTS } from '../src/variants/index.ts';

const STANDARD = new Set(['server-error', 'rate-limited', 'timeout', 'network-error', 'unauthorized', 'session-expired']);

function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

const total = API_VARIANTS.reduce((t, e) => t + e.variants.length, 0);
const specific = API_VARIANTS.reduce((t, e) => t + e.variants.filter((v) => !STANDARD.has(v.id)).length, 0);

const out = [
  '# Scenario reference',
  '',
  'Everything QA can select in the dashboard. Generated from `src/scenarios/` and `src/variants/` by `npm run docs:scenarios`; do not edit by hand.',
  '',
  `- **${SCENARIOS.length} starting scenarios** (dashboard → Scenario). Loading one resets all data and clears overrides.`,
  `- **${total} API scenarios across ${API_VARIANTS.length} APIs** (dashboard → API scenarios): ${specific} endpoint-specific responses, plus the standard 500, 429, timeout and dropped-connection responses on every API and the two 401 responses on every login-protected API.`,
  '',
  '## 1. Starting scenarios',
  '',
];

for (const group of new Set(SCENARIOS.map((s) => s.group))) {
  out.push(`### ${group}`, '', '| Scenario | Id | What it sets up |', '|---|---|---|');
  for (const s of SCENARIOS.filter((x) => x.group === group)) out.push(`| ${cell(s.title)} | \`${s.id}\` | ${cell(s.description)} |`);
  out.push('');
}

out.push(
  '## 2. API scenarios',
  '',
  'Pick the API, then the response. **Only next request** forces it once; untick it to keep it until removed under Failure simulation. Forced responses do not change mock data, so the next normal request reflects the real mock state again.',
  '',
);

for (const module of new Set(API_VARIANTS.map((e) => e.module))) {
  out.push(`### ${module}`, '');
  for (const e of API_VARIANTS.filter((x) => x.module === module)) {
    out.push(`#### ${cell(e.title)} — \`${e.method} ${e.path}\``, '', '| Response | HTTP | What the app should do |', '|---|---|---|');
    for (const v of e.variants) out.push(`| ${cell(v.label)} | ${v.status || 'none'} | ${cell(v.expect)} |`);
    out.push('');
  }
}

writeFileSync(new URL('../docs/scenarios.md', import.meta.url), out.join('\n'));
console.log(`docs/scenarios.md: ${SCENARIOS.length} scenarios, ${total} API scenarios`);
