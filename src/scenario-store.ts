import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findEndpoint } from './catalogue/index.ts';
import { scenarios as builtIns, type Scenario } from './catalogue/scenarios.ts';
import { pageKinds } from './pages/hosted.ts';

/**
 * Scenarios testers create or change from the dashboard. They live in one JSON file so they survive
 * restarts: new scenarios, edited copies of built-in ones, and the ids of built-ins the tester deleted.
 * Built-ins themselves stay in code, so a built-in added later still shows up.
 */
interface SavedFile {
  version: 1;
  saved: Scenario[];
  deleted: string[];
}

export class ScenarioError extends Error {}

const defaultDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');

/** Read on every call so tests (and MOCK_DATA_DIR) can point the store somewhere else. */
export function scenariosFile(): string {
  return join(resolve(process.env.MOCK_DATA_DIR ?? defaultDir), 'scenarios.json');
}

function load(): SavedFile {
  const file = scenariosFile();
  if (!existsSync(file)) return { version: 1, saved: [], deleted: [] };
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<SavedFile>;
    return { version: 1, saved: Array.isArray(parsed.saved) ? parsed.saved : [], deleted: Array.isArray(parsed.deleted) ? parsed.deleted : [] };
  } catch (error) {
    throw new ScenarioError(`Cannot read ${file}: ${(error as Error).message}. Fix or delete the file.`);
  }
}

function persist(data: SavedFile): void {
  const file = scenariosFile();
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  writeFileSync(temp, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(temp, file);
}

const builtInIds = new Set(builtIns.map((scenario) => scenario.id));

export interface ListedScenario extends Scenario {
  builtIn: boolean;
  /** A built-in the tester changed; it can be restored. */
  edited: boolean;
}

/** Built-ins first (in code order, edited copies in place), then the tester's own in creation order. */
export function listScenarios(): { scenarios: ListedScenario[]; deleted: Array<{ id: string; title: string }> } {
  const data = load();
  const saved = new Map(data.saved.map((scenario) => [scenario.id, scenario]));
  const deleted = new Set(data.deleted);
  const list: ListedScenario[] = [];
  for (const builtIn of builtIns) {
    if (deleted.has(builtIn.id)) continue;
    const edited = saved.get(builtIn.id);
    list.push({ ...(edited ?? builtIn), builtIn: true, edited: Boolean(edited) });
  }
  for (const scenario of data.saved) if (!builtInIds.has(scenario.id)) list.push({ ...scenario, builtIn: false, edited: false });
  return {
    scenarios: list,
    deleted: builtIns.filter((scenario) => deleted.has(scenario.id)).map(({ id, title }) => ({ id, title })),
  };
}

export function findScenario(id: string): ListedScenario | undefined {
  return listScenarios().scenarios.find((scenario) => scenario.id === id);
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'scenario';
}

/** Checks a scenario sent by the dashboard and returns a clean copy. */
export function validScenario(input: unknown): Omit<Scenario, 'id'> & { id?: string } {
  const value = (input ?? {}) as Record<string, unknown>;
  const title = String(value.title ?? '').trim();
  if (!title) throw new ScenarioError('Give the scenario a title.');
  if (title.length > 120) throw new ScenarioError('Title must be 120 characters or fewer.');
  const group = String(value.group ?? '').trim() || 'My scenarios';
  const description = String(value.description ?? '').trim();
  const id = value.id === undefined || value.id === '' ? undefined : String(value.id).trim();
  if (id !== undefined && !/^[a-z0-9_-]{1,60}$/i.test(id)) throw new ScenarioError('Id may only use letters, digits, _ and - (60 at most).');

  const rawSteps = Array.isArray(value.steps) ? value.steps : [];
  const seenApis = new Set<string>();
  const steps = rawSteps.map((raw, index) => {
    const step = (raw ?? {}) as Record<string, unknown>;
    const endpoint = findEndpoint(String(step.endpoint ?? ''));
    if (!endpoint) throw new ScenarioError(`Step ${index + 1}: pick an API.`);
    const preset = String(step.preset ?? '');
    if (!endpoint.presets.some((item) => item.id === preset)) throw new ScenarioError(`Step ${index + 1}: ${endpoint.id} has no response type "${preset}".`);
    if (seenApis.has(endpoint.id)) throw new ScenarioError(`${endpoint.method} ${endpoint.path} is listed twice. Keep one response per API.`);
    seenApis.add(endpoint.id);
    return { endpoint: endpoint.id, preset };
  });

  const rawPages = Array.isArray(value.pages) ? value.pages : [];
  const seenPages = new Set<string>();
  const pages = rawPages.map((raw, index) => {
    const page = (raw ?? {}) as Record<string, unknown>;
    const kind = pageKinds.find((item) => item.kind === page.kind);
    if (!kind) throw new ScenarioError(`Page ${index + 1}: pick a mock page.`);
    const outcome = String(page.outcome ?? '');
    if (!kind.outcomes.some((item) => item.id === outcome)) throw new ScenarioError(`Page ${index + 1}: ${kind.label} has no outcome "${outcome}".`);
    if (seenPages.has(kind.kind)) throw new ScenarioError(`${kind.label} is listed twice. Keep one outcome per page.`);
    seenPages.add(kind.kind);
    return { kind: kind.kind, outcome };
  });

  return { id, group, title, description, steps, ...(pages.length ? { pages } : {}) };
}

/** Creates a new scenario; the id comes from the title unless one is given. */
export function createScenario(input: unknown): ListedScenario {
  const clean = validScenario(input);
  const data = load();
  const taken = new Set([...builtInIds, ...data.saved.map((scenario) => scenario.id)]);
  if (clean.id && taken.has(clean.id)) throw new ScenarioError(`A scenario with id ${clean.id} already exists.`);
  let id = clean.id ?? slug(clean.title);
  for (let n = 2; taken.has(id); n += 1) id = `${slug(clean.title)}_${n}`;
  data.saved.push({ ...clean, id });
  persist(data);
  return findScenario(id)!;
}

/** Saves changes to any scenario. A changed built-in is stored as an edited copy under the same id. */
export function updateScenario(id: string, input: unknown): ListedScenario {
  if (!findScenario(id)) throw new ScenarioError(`Unknown scenario ${id}`);
  const clean = { ...validScenario(input), id };
  const data = load();
  const index = data.saved.findIndex((scenario) => scenario.id === id);
  if (index >= 0) data.saved[index] = clean;
  else data.saved.push(clean);
  persist(data);
  return findScenario(id)!;
}

/** Removes a tester scenario for good; a built-in is only hidden and can be restored. */
export function deleteScenario(id: string): void {
  if (!findScenario(id)) throw new ScenarioError(`Unknown scenario ${id}`);
  const data = load();
  data.saved = data.saved.filter((scenario) => scenario.id !== id);
  if (builtInIds.has(id)) data.deleted = [...new Set([...data.deleted, id])];
  persist(data);
}

/** Puts a built-in back to how it ships: undoes edits and deletion. */
export function restoreScenario(id: string): ListedScenario {
  if (!builtInIds.has(id)) throw new ScenarioError(`${id} is not a built-in scenario.`);
  const data = load();
  data.saved = data.saved.filter((scenario) => scenario.id !== id);
  data.deleted = data.deleted.filter((item) => item !== id);
  persist(data);
  return findScenario(id)!;
}
