import type { CurrencyCode } from '../../types/trip.ts';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  locale: string;
  name: string;
  minorDecimals: number;
}

export const CURRENCY_CONFIG: Record<CurrencyCode, CurrencyConfig> = {
  INR: { code: 'INR', symbol: '₹', locale: 'en-IN', name: 'Indian Rupee', minorDecimals: 2 },
  USD: { code: 'USD', symbol: '$', locale: 'en-US', name: 'US Dollar', minorDecimals: 2 },
  EUR: { code: 'EUR', symbol: '€', locale: 'de-DE', name: 'Euro', minorDecimals: 2 },
  GBP: { code: 'GBP', symbol: '£', locale: 'en-GB', name: 'British Pound', minorDecimals: 2 },
};

export function toMinor(decimalAmount: number): number {
  if (!Number.isFinite(decimalAmount) || decimalAmount < 0) {
    throw new Error(`Invalid monetary amount: ${decimalAmount}`);
  }
  return Math.round(decimalAmount * 100);
}

export function fromMinor(minor: number): number {
  if (!Number.isFinite(minor)) {
    throw new Error(`Invalid minor amount: ${minor}`);
  }
  return minor / 100;
}

export function formatMoney(minor: number, currency: CurrencyCode): string {
  const cfg = CURRENCY_CONFIG[currency] ?? CURRENCY_CONFIG.INR;
  const safeMinor = Math.round(minor);
  const isNegative = safeMinor < 0;
  const absMinor = Math.abs(safeMinor);
  const hasFraction = absMinor % 100 !== 0;

  const formattedNumber = new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: hasFraction ? cfg.minorDecimals : 0,
    maximumFractionDigits: cfg.minorDecimals,
  }).format(absMinor / 100);

  return `${isNegative ? '-' : ''}${cfg.symbol}${formattedNumber}`;
}

export function formatSignedMoney(minor: number, currency: CurrencyCode): string {
  const safeMinor = Math.round(minor);
  if (safeMinor > 0) {
    return `+${formatMoney(safeMinor, currency)}`;
  }
  return formatMoney(safeMinor, currency);
}
