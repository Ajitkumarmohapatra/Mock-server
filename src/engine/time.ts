const IST_OFFSET_MS = 330 * 60 * 1000;

function istFields(date: Date): string[] {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS).toISOString();
  return [shifted.slice(0, 10), shifted.slice(11, 19), shifted.slice(19, 23)];
}

/** `2026-10-13T10:27:03+05:30` — FP v2 objects, mandates, payments. */
export function istTimestamp(date = new Date()): string {
  const [day, time] = istFields(date);
  return `${day}T${time}+05:30`;
}

/** `2026-10-13T11:08:18+0530` — POA objects and the webhook envelope `time`. */
export function istTimestampCompact(date = new Date()): string {
  const [day, time] = istFields(date);
  return `${day}T${time}+0530`;
}

/** `2026-09-26T00:53:01.897+0530` — kyc_request objects. */
export function istTimestampMillis(date = new Date()): string {
  const [day, time, millis] = istFields(date);
  return `${day}T${time}${millis}+0530`;
}

/** `2026-10-13` in IST, shifted by whole days. */
export function istDate(offsetDays = 0, date = new Date()): string {
  return istFields(new Date(date.getTime() + offsetDays * 86_400_000))[0];
}
