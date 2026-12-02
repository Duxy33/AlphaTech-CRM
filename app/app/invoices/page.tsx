import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { LineItems } from "@/components/line-items";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createInvoice } from "@/app/actions/finance";
import { effectiveInvoiceStatus, getRateMap, outstandingCents, toBase } from "@/lib/finance";
import { fmtDate } from "@/lib/format";
import { CURRENCIES, money } from "@/lib/money";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; customer?: string; job?: string; error?: string }>;
}) {
  const tenant = await guard("finance.view");
  const params = await searchParams;
  const status = params.status ?? "ALL";
  const base = tenant.business.baseCurrency;
  const rates = await getRateMap(tenant.business.id, base);

  const [invoices, customers, jobs] = await Promise.all([
    prisma.invoice.findMany({
      where: { businessId: tenant.business.id, ...(status === "ALL" ? {} : { status }) },
      include: { customer: true },
      orderBy: [{ issueDate: "desc" }],
      take: 100,
    }),
    prisma.customer.findMany({
      where: { businessId: tenant.business.id, isArchived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.job.findMany({
      where: { businessId: tenant.business.id, status: { not: "CANCELLED" } },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: { id: true, title: true, currency: true },
    }),
  ]);

  const rows = invoices.map((i) => ({ ...i, derived: effectiveInvoiceStatus(i) }));
  const outstandingTotal = rows
    .filter((i) => ["SENT", "PARTIALLY_PAID", "OVERDUE"].includes(i.derived))
    .reduce((s, i) => s + (toBase(outstandingCents(i), i.currency, rates) ?? 0), 0);
  const overdueTotal = rows
    .filter((i) => i.derived === "OVERDUE")
    .reduce((s, i) => s + (toBase(outstandingCents(i), i.currency, rates) ?? 0), 0);
  const paidThisYear = rows
    .filter((i) => i.issueDate.getFullYear() === new Date().getFullYear())
    .reduce((s, i) => s + (toBase(i.amountPaidCents, i.currency, rates) ?? 0), 0);

  const job = params.job ? jobs.find((j) => j.id === params.job) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Invoices"
        subtitle="Balances are tracked in the invoice currency. Converted totals below use recorded exchange rates only."
        actions={
          <a href="#new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={13} /> New invoice
          </a>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Panel className="py-3.5">
          <p className="eyebrow">Outstanding</p>
          <p className="numeric mt-1.5 text-[22px] font-medium" style={{ color: "var(--warn)" }}>
            {money(outstandingTotal, base, { compact: true })}
          </p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">Base-currency equivalent</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Overdue</p>
          <p className="numeric mt-1.5 text-[22px] font-medium" style={{ color: "var(--danger)" }}>
            {money(overdueTotal, base, { compact: true })}
          </p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">{rows.filter((r) => r.derived === "OVERDUE").length} invoices past due</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Collected this year</p>
          <p className="numeric mt-1.5 text-[22px] font-medium" style={{ color: "var(--ok)" }}>
            {money(paidThisYear, base, { compact: true })}
          </p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">Recorded payments</p>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <Panel padded={false} className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {["ALL", "DRAFT", "SENT", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID"].map((s) => (
                <Link key={s} href={`/app/invoices?status=${s}`} className={`chip text-[10.5px] ${status === s ? "chip-accent" : ""}`}>
                  {s.replaceAll("_", " ").toLowerCase()}
                </Link>
              ))}
            </div>
            <Link href="/app/payments" className="btn btn-sm">
              <Icon name="wallet" size={12} /> Payments
            </Link>
          </div>

          {rows.length === 0 ? (
            <Empty icon="receipt" title="No invoices" hint="Create one from an accepted quotation or a job." />
          ) : (
            <Table head={["Invoice", "Customer", "Status", "Due", "Total", "Balance"]}>
              {rows.map((inv) => (
                <tr key={inv.id}>
                  <td>
                    <Link href={`/app/invoices/${inv.id}`} className="numeric font-medium hover:text-[var(--accent)]">
                      {inv.number}
                    </Link>
                    <p className="mt-0.5 text-[10px] text-[var(--faint)]">{fmtDate(inv.issueDate)}</p>
                  </td>
                  <td className="text-[11.5px] text-[var(--muted)]">{inv.customer?.name ?? "—"}</td>
                  <td>
                    <Badge value={inv.derived} />
                  </td>
                  <td className="text-[11px] text-[var(--muted)]">{fmtDate(inv.dueDate)}</td>
                  <td className="numeric">{money(inv.totalCents, inv.currency)}</td>
                  <td className="numeric" style={{ color: outstandingCents(inv) > 0 ? "var(--warn)" : "var(--ok)" }}>
                    {money(outstandingCents(inv), inv.currency)}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>

        <Panel className="scroll-mt-20">
          <div id="new" />
          <PanelHead title="New invoice" icon="receipt" subtitle="Tax applied from your business settings" />
          {params.error && (
            <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2 text-[11.5px] text-[var(--danger)]">
              {params.error === "items" ? "Add at least one valid line item." : "That linked record was not found."}
            </p>
          )}
          <form action={createInvoice} className="space-y-2.5">
            <Field label="Customer">
              <select name="customerId" className="select" defaultValue={params.customer ?? ""}>
                <option value="">No customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Job (optional)">
              <select name="jobId" className="select" defaultValue={params.job ?? ""}>
                <option value="">Not linked to a job</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            </Field>
            <LineItems currency={job?.currency ?? tenant.business.baseCurrency} withTax taxRate={tenant.business.taxRate} />
            <div className="grid grid-cols-2 gap-2.5">
              <SelectField
                name="currency"
                label="Currency"
                defaultValue={job?.currency ?? tenant.business.baseCurrency}
                options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))}
              />
              <Field label="Due date">
                <input name="dueDate" type="date" className="input" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Discount">
                <input name="discount" className="input" inputMode="decimal" placeholder="0.00" />
              </Field>
              <SelectField
                name="status"
                label="Issue as"
                options={[
                  { value: "SENT", label: "Issued" },
                  { value: "DRAFT", label: "Draft" },
                ]}
              />
            </div>
            <Field label="Notes">
              <textarea name="notes" className="textarea" rows={2} placeholder="Bank details, reference instructions…" />
            </Field>
            <button className="btn btn-primary w-full" type="submit">
              Create invoice
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
