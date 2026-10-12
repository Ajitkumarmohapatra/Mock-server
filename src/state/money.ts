import type { Folio } from './store.ts';

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function rupees(amount: number): string {
  const whole = Number.isInteger(amount);
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function hasAtMostTwoDecimals(value: number): boolean {
  return (String(value).split('.')[1]?.length ?? 0) <= 2;
}

export function addToFolio(folio: Folio, units: number, cost: number): void {
  folio.units = Number((folio.units + units).toFixed(3));
  folio.invested = round2(folio.invested + cost);
}

export function takeFromFolio(folio: Folio, amount: number, nav: number): { units: number; cost: number } {
  const units = Math.min(Number((amount / nav).toFixed(3)), folio.units);
  const cost = folio.units > 0 ? round2((folio.invested * units) / folio.units) : 0;
  addToFolio(folio, -units, -cost);
  return { units, cost };
}
