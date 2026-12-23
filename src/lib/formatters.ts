import type { CurrencyCode, Language } from '@/src/types/khata';

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR', lang: Language = 'en'): string {
  const locale = currency === 'INR' ? (lang === 'hi' ? 'hi-IN' : 'en-IN') : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatDateShort(isoDate: string, lang: Language = 'en'): string {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}
