export interface CurrencyMeta {
  code: string;
  symbol: string;
  name: string;
  rateFromInr: number;
}

const FALLBACK_RATES: Record<string, number> = {
  INR: 1,
  USD: 0.0118,
  EUR: 0.0109,
  GBP: 0.0093,
  AED: 0.0434,
  SGD: 0.0158,
  AUD: 0.0182,
  CAD: 0.0165,
  JPY: 1.79,
  THB: 0.41,
};

export const SUPPORTED_CURRENCIES: Array<{ code: string; symbol: string; name: string }> = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'AED', symbol: 'AED ', name: 'UAE Dirham' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
  { code: 'THB', symbol: '฿', name: 'Thai Baht' },
];

let cachedRates: { rates: Record<string, number>; updatedAt: number; source: string } = {
  rates: { ...FALLBACK_RATES },
  updatedAt: 0,
  source: 'cached',
};

export async function getExchangeRates(): Promise<{
  base: 'INR';
  rates: Record<string, number>;
  updatedAt: string;
  source: string;
}> {
  const now = Date.now();
  if (now - cachedRates.updatedAt < 60 * 60 * 1000 && cachedRates.updatedAt > 0) {
    return {
      base: 'INR',
      rates: cachedRates.rates,
      updatedAt: new Date(cachedRates.updatedAt).toISOString(),
      source: cachedRates.source,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch('https://open.er-api.com/v6/latest/INR', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as { result?: string; rates?: Record<string, number> };
      if (data.result === 'success' && data.rates) {
        const filtered: Record<string, number> = { INR: 1 };
        for (const item of SUPPORTED_CURRENCIES) {
          filtered[item.code] = data.rates[item.code] || FALLBACK_RATES[item.code];
        }
        cachedRates = {
          rates: filtered,
          updatedAt: now,
          source: 'live',
        };
      }
    }
  } catch {
    if (cachedRates.updatedAt === 0) {
      cachedRates.updatedAt = now;
      cachedRates.source = 'fallback';
    }
  }

  return {
    base: 'INR',
    rates: cachedRates.rates,
    updatedAt: new Date(cachedRates.updatedAt || now).toISOString(),
    source: cachedRates.source,
  };
}

export function convertFromInr(amountInr: number, currencyCode: string, rates: Record<string, number>): {
  code: string;
  symbol: string;
  numeric: number;
  formatted: string;
} {
  const code = SUPPORTED_CURRENCIES.some((c) => c.code === currencyCode) ? currencyCode : 'INR';
  const meta = SUPPORTED_CURRENCIES.find((c) => c.code === code) || SUPPORTED_CURRENCIES[0];
  const rate = rates[code] ?? FALLBACK_RATES[code] ?? 1;
  const raw = amountInr * rate;
  const decimals = code === 'INR' || code === 'JPY' ? 0 : 2;
  const numeric = Number(raw.toFixed(decimals));
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(numeric);

  return {
    code,
    symbol: meta.symbol,
    numeric,
    formatted: `${meta.symbol}${formatted}`,
  };
}
