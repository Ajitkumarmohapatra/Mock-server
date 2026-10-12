const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const MARKET_HOLIDAYS = new Set([
  '2026-01-15',
  '2026-01-26',
  '2026-03-03',
  '2026-03-26',
  '2026-03-31',
  '2026-04-03',
  '2026-04-14',
  '2026-05-01',
  '2026-05-28',
  '2026-06-26',
  '2026-09-14',
  '2026-10-02',
  '2026-10-20',
  '2026-11-10',
  '2026-11-24',
  '2026-12-25',
]);

export function iso(date: Date = new Date()): string {
  return date.toISOString();
}

export function istDay(date: Date = new Date()): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function istHour(date: Date = new Date()): number {
  return new Date(date.getTime() + IST_OFFSET_MS).getUTCHours();
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function addMonths(day: string, months: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function isBusinessDay(day: string): boolean {
  const weekday = new Date(`${day}T00:00:00.000Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !MARKET_HOLIDAYS.has(day);
}

export function addBusinessDays(day: string, count: number): string {
  let current = day;
  let left = count;
  while (left > 0) {
    current = addDays(current, 1);
    if (isBusinessDay(current)) left -= 1;
  }
  return current;
}

export function tradeDate(now: Date = new Date()): string {
  const today = istDay(now);
  return isBusinessDay(today) && istHour(now) < 15 ? today : addBusinessDays(today, 1);
}

export function allotmentFromDay(day: string): string {
  return `${addDays(addBusinessDays(day, 1), 1)}T00:00:00.000Z`;
}

export function allotmentFromInstant(at: string): string {
  const day = istDay(new Date(at));
  const target = addDays(addBusinessDays(day, 1), 1);
  const shift = Date.parse(`${target}T00:00:00.000Z`) - Date.parse(`${day}T00:00:00.000Z`);
  return new Date(Date.parse(at) + shift).toISOString();
}

export function withdrawalDates(now: Date = new Date()) {
  const trade = tradeDate(now);
  return { tradeDate: trade, usuallyPaidOutBy: addBusinessDays(trade, 3), latestBy: addBusinessDays(trade, 5) };
}

function calendarDay(value: string): string {
  return value.length > 10 ? istDay(new Date(value)) : value;
}

export function displayDay(value: string): string {
  const [y, m, d] = calendarDay(value).split('-');
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function shortDay(value: string): string {
  const [, m, d] = calendarDay(value).split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
}
