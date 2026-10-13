import { randomBytes } from 'node:crypto';

export type PartnerObject = Record<string, unknown>;

/** type -> id -> latest partner representation of that object */
const objects = new Map<string, Map<string, PartnerObject>>();
/** "type:id" -> request-only facts the partner keeps but does not echo (postback urls...) */
const meta = new Map<string, Record<string, unknown>>();

const FIRST_INTEGER_ID = 9_000_000;
let counter = FIRST_INTEGER_ID;

export function nextInteger(): number {
  counter += 1;
  return counter;
}

export function newStringId(prefix: string): string {
  return `${prefix}${randomBytes(16).toString('hex')}`;
}

function bucket(type: string): Map<string, PartnerObject> {
  let found = objects.get(type);
  if (!found) {
    found = new Map();
    objects.set(type, found);
  }
  return found;
}

export function getObject(type: string, id: unknown): PartnerObject | undefined {
  return objects.get(type)?.get(String(id));
}

export function saveObject(type: string, value: PartnerObject): PartnerObject {
  const key = String(value.id);
  const merged = { ...(bucket(type).get(key) ?? {}), ...value };
  bucket(type).set(key, merged);
  return merged;
}

export function listObjects(type: string): PartnerObject[] {
  return [...(objects.get(type)?.values() ?? [])];
}

export function findObject(type: string, field: string, value: unknown): PartnerObject | undefined {
  return listObjects(type).find((item) => String(item[field]) === String(value));
}

export function getMeta(type: string, id: unknown): Record<string, unknown> {
  return meta.get(`${type}:${id}`) ?? {};
}

export function setMeta(type: string, id: unknown, patch: Record<string, unknown>): void {
  meta.set(`${type}:${id}`, { ...getMeta(type, id), ...patch });
}

export function allObjects(): Array<{ type: string; id: string; value: PartnerObject; meta: Record<string, unknown> }> {
  const rows = [];
  for (const [type, items] of objects) {
    for (const [id, value] of items) rows.push({ type, id, value, meta: getMeta(type, id) });
  }
  return rows;
}

export function deleteObject(type: string, id: string): void {
  objects.get(type)?.delete(id);
  meta.delete(`${type}:${id}`);
}

export function resetStore(): void {
  objects.clear();
  meta.clear();
  counter = FIRST_INTEGER_ID;
}
