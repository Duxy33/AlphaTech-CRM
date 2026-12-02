import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { recordPayment } from "@/app/actions/finance";
import { effectiveInvoiceStatus, getRateMap, outstandingCents, toBase } from "@/lib/finance";
import { fmtDate } from "@/lib/format";
import { PAYMENT_METHODS, money, paymentMethodLabel } from "@/lib/money";

export const metadata = { title: "Payments" };

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; method?: string }>;
}) {
  const tenant = await guard("finance.view");
  const params = await searchParams;
  const base = tenant.business.baseCurrency;
  const rates = await getRateMap(tenant.business.id, base);

  const [payments, openInvoices] = await Promise.all([
    prisma.payment.findMany({
      where: { businessId: tenant.business.id, ...(params.method ? { method: params.method } : {}) },
      include: { invoice: true, customer: true },
      orderBy: { receivedAt: "desc" },
      take: 100,
    }),
    prisma.invoice.findMany({
      where: { businessId: tenant.business.id, status: { in: ["SENT", "PARTIALLY_PAID", "OVERDUE"] } },
      include: { customer: true },
      orderBy: { dueDate: "asc" },
    }),
  ]);

  const open = openInvoices
    .map((i) => ({ ...i, derived: effectiveInvoiceStatus(i), balance: outstandingCents(i) }))
    .filter((i) => i.balance > 0);

  const byMethod = new Map<string, number>();
  for (const p of payments) {
    const converted = toBase(p.amountCents, p.currency, rates);
    if (converted === null) continue;
    byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + converted);
  }
  const totalCollected = [...byMethod.values()].reduce((s, v) => s + v, 0);
  const unconverted = payments.filter((p) => toBase(p.amountCents, p.currency, rates) === null).length;

  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Payments"
        subtitle="Every receipt with its method, reference and who confirmed it. Mobile money and cash sit alongside bank and card."
        actions={
          <Link href="#record" className="btn btn-primary btn-sm">
            <Icon name="plus" size={13} /> Record payment
          </Link>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel className="py-3.5">
          <p className="eyebrow">Collected (base)</p>
          <p className="numeric mt-1.5 text-[22px] font-medium" style={{ color: "var(--ok)" }}>
            {money(totalCollected, base, { compact: true })}
          </p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">{payments.length} receipts in view</p>
        </Panel>
        {[...byMethod.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([method, value]) => (
            <Panel key={method} className="py-3.5">
              <p className="eyebrow">{paymentMethodLabel(method)}</p>
              <p className="numeric mt-1.5 text-[22px] font-medium">{money(value, base, { compact: true })}</p>
              <p className="mt-1 text-[10px] text-[var(--faint)]">
                {payments.filter((p) => p.method === method).length} payments
              </p>
            </Panel>
          ))}
      </div>

      {unconverted > 0 && (
        <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--warn)_35%,transparent)] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-2.5 text-[11.5px] text-[var(--warn)]">
          {unconverted} payment(s) are in a currency with no recorded rate, so they are excluded from the
          base-currency totals.{" "}
          <Link href="/app/settings#rates" className="underline">
            Record a rate
          </Link>
          .
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-3">
          <Panel padded={false} className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                <Link href="/app/payments" className={`chip text-[10.5px] ${!params.method ? "chip-accent" : ""}`}>
                  All methods
                </Link>
                {PAYMENT_METHODS.map((m) => (
                  <Link
                    key={m.value}
                    href={`/app/payments?method=${m.value}`}
                    className={`chip text-[10.5px] ${params.method === m.value ? "chip-accent" : ""}`}
                  >
                    {m.label}
                  </Link>
                ))}
              </div>
            </div>
            {payments.length === 0 ? (
              <Empty icon="wallet" title="No payments recorded" hint="Record a receipt against an open invoice." />
            ) : (
              <Table head={["Date", "Invoice", "Customer", "Method", "Reference", "Amount"]}>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="text-[11px] text-[var(--muted)]">{fmtDate(p.receivedAt)}</td>
                    <td>
                      <Link href={`/app/invoices/${p.invoiceId}`} className="numeric font-medium hover:text-[var(--accent)]">
                        {p.invoice.number}
                      </Link>
                    </td>
                    <td className="text-[11.5px] text-[var(--muted)]">{p.customer?.name ?? "—"}</td>
                    <td>
                      <span className="chip text-[10px]">{paymentMethodLabel(p.method)}</span>
                    </td>
                    <td className="text-[10.5px] text-[var(--faint)]">{p.reference ?? "—"}</td>
                    <td className="numeric" style={{ color: "var(--ok)" }}>
                      {money(p.amountCents, p.currency)}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Open invoices" subtitle="Balances awaiting payment" />
            {open.length === 0 ? (
              <Empty icon="check" title="Nothing outstanding" hint="Every issued invoice is settled." />
            ) : (
              <Table head={["Invoice", "Customer", "Due", "Status", "Balance"]}>
                {open.slice(0, 12).map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <Link href={`/app/invoices/${inv.id}`} className="numeric font-medium hover:text-[var(--accent)]">
                        {inv.number}
                      </Link>
                    </td>
                    <td className="text-[11.5px] text-[var(--muted)]">{inv.customer?.name ?? "—"}</td>
                    <td className="text-[11px] text-[var(--muted)]">{fmtDate(inv.dueDate)}</td>
                    <td>
                      <Badge value={inv.derived} />
                    </td>
                    <td className="numeric" style={{ color: "var(--warn)" }}>
                      {money(inv.balance, inv.currency)}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>

        <Panel className="scroll-mt-20">
          <div id="record" />
          <PanelHead title="Record a payment" icon="wallet" subtitle="Confirmation is explicit — never assumed" />
          {params.error && (
            <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2 text-[11.5px] text-[var(--danger)]">
              {params.error === "exceeds"
                ? "That amount exceeds the invoice balance."
                : params.error === "invoice"
                  ? "Select a valid invoice in this workspace."
                  : params.error === "amount"
                    ? "Enter an amount greater than zero."
                    : "That invoice cannot receive payments."}
            </p>
          )}
          {open.length === 0 ? (
            <p className="text-[11.5px] text-[var(--muted)]">There are no open invoices to pay. Create or issue one first.</p>
          ) : (
            <form action={recordPayment} className="space-y-2.5">
              <Field label="Invoice">
                <select name="invoiceId" className="select" required defaultValue="">
                  <option value="" disabled>
                    Choose an invoice…
                  </option>
                  {open.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.number} · {inv.customer?.name ?? "—"} · {money(inv.balance, inv.currency)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Amount">
                <input name="amount" className="input" inputMode="decimal" placeholder="0.00" required />
              </Field>
              <SelectField name="method" label="Method" options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))} />
              <Field label="Reference">
                <input name="reference" className="input" placeholder="EcoCash ref, bank slip…" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Received">
                  <input name="receivedAt" type="date" className="input" />
                </Field>
                <Field label="Rate to base">
                  <input name="exchangeRate" className="input" inputMode="decimal" defaultValue="1" />
                </Field>
              </div>
              <Field label="Tendered / memo">
                <input name="amountTendered" className="input" placeholder="e.g. customer paid 20 ZiG notes" />
              </Field>
              <button className="btn btn-primary w-full" type="submit">
                Confirm payment
              </button>
              <p className="text-[10px] leading-relaxed text-[var(--faint)]">
                Payment currency matches the invoice currency. To settle a foreign-currency payment,
                record it against an invoice in that currency or agree the conversion with the customer first.
              </p>
            </form>
          )}
        </Panel>
      </div>
    </div>
  );
}
