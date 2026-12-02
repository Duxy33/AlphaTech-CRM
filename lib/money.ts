export const CURRENCIES = [
  { code: "USD", label: "US Dollar", symbol: "$", locale: "en-US" },
  { code: "ZiG", label: "Zimbabwe Gold", symbol: "ZiG", locale: "en-ZW" },
  { code: "ZAR", label: "South African Rand", symbol: "R", locale: "en-ZA" },
  { code: "BWP", label: "Botswana Pula", symbol: "P", locale: "en-BW" },
  { code: "GBP", label: "Pound Sterling", symbol: "£", locale: "en-GB" },
  { code: "EUR", label: "Euro", symbol: "€", locale: "en-IE" },
  { code: "AED", label: "UAE Dirham", symbol: "AED", locale: "en-AE" },
  { code: "MWK", label: "Malawian Kwacha", symbol: "MK", locale: "en-MW" },
  { code: "ZMW", label: "Zambian Kwacha", symbol: "K", locale: "en-ZM" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

export function currencyMeta(code: string) {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

export function isSupportedCurrency(code: string) {
  return CURRENCIES.some((c) => c.code === code);
}

/** Format an integer minor-unit amount (cents) for display. */
export function money(cents: number, currency = "USD", opts?: { compact?: boolean }) {
  const meta = currencyMeta(currency);
  const value = (cents || 0) / 100;
  if (opts?.compact && Math.abs(value) >= 1000) {
    const units = [
      { v: 1_000_000_000, s: "B" },
      { v: 1_000_000, s: "M" },
      { v: 1_000, s: "k" },
    ];
    const unit = units.find((u) => Math.abs(value) >= u.v)!;
    const n = value / unit.v;
    return `${meta.symbol}${n.toFixed(n >= 100 ? 0 : 1).replace(/\.0$/, "")}${unit.s}`;
  }
  if (currency === "ZiG") {
    return `ZiG ${new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)}`;
  }
  try {
    return new Intl.NumberFormat(meta.locale, {
      style: "currency",
      currency: currency === "ZiG" ? "USD" : currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
      .format(value)
      .replace(/^[A-Z]{3}/, meta.symbol);
  } catch {
    return `${meta.symbol}${value.toFixed(2)}`;
  }
}

/** Parse a user-entered decimal string into integer cents. */
export function toCents(input: FormDataEntryValue | string | null | undefined): number {
  if (input === null || input === undefined) return 0;
  const raw = String(input).replace(/[^0-9.\-]/g, "");
  if (!raw) return 0;
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function num(input: FormDataEntryValue | null | undefined, fallback = 0): number {
  const n = Number.parseFloat(String(input ?? ""));
  return Number.isFinite(n) ? n : fallback;
}

export function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

/** Convert an amount in minor units using an explicit rate; never implicit. */
export function convertCents(cents: number, rate: number) {
  return Math.round(cents * (Number.isFinite(rate) && rate > 0 ? rate : 1));
}

export const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "ECOCASH", label: "EcoCash" },
  { value: "ONEMONEY", label: "OneMoney" },
  { value: "INNBUCKS", label: "InnBucks" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "CARD", label: "Card" },
  { value: "OTHER", label: "Other" },
] as const;

export function paymentMethodLabel(value: string) {
  return PAYMENT_METHODS.find((m) => m.value === value)?.label ?? value;
}
