import { money } from "@/lib/money";

/**
 * Fixed row set of line items posted as repeated fields. Server-side totals are
 * always recomputed from these values — the browser never decides a total.
 */
export function LineItems({
  count = 4,
  currency,
  label = "Line items",
  withTax,
  taxRate,
}: {
  count?: number;
  currency: string;
  label?: string;
  withTax?: boolean;
  taxRate?: number;
}) {
  return (
    <div>
      <p className="label">{label}</p>
      <div className="space-y-2">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="grid grid-cols-[1fr_58px_92px] gap-1.5">
            <input
              name="itemDescription"
              className="input h-9 text-[12px]"
              placeholder={i === 0 ? "e.g. Supply and fit 2 basins" : "Description"}
              aria-label={`Item ${i + 1} description`}
            />
            <input
              name="itemQty"
              className="input h-9 text-[12px]"
              placeholder="Qty"
              inputMode="decimal"
              aria-label={`Item ${i + 1} quantity`}
            />
            <input
              name="itemPrice"
              className="input h-9 text-[12px]"
              placeholder="Unit"
              inputMode="decimal"
              aria-label={`Item ${i + 1} unit price`}
            />
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] text-[var(--faint)]">
        Unit prices in {currency}
        {withTax ? ` · tax applied at ${taxRate ?? 0}% on the discounted subtotal` : ""}. Blank rows are ignored.
      </p>
      <p className="mt-1 text-[10px] text-[var(--faint)]">
        Example: 3 × {money(45000, currency)} = {money(135000, currency)}
      </p>
    </div>
  );
}
