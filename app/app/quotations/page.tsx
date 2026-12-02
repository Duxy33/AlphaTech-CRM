import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { LineItems } from "@/components/line-items";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createQuotation } from "@/app/actions/finance";
import { fmtDate } from "@/lib/format";
import { CURRENCIES, money } from "@/lib/money";

export const metadata = { title: "Quotations" };

export default async function QuotationsPage({
  searchParams,
}: {
  searchParams: Promise<{ customer?: string; lead?: string; status?: string; error?: string }>;
}) {
  const tenant = await guard("finance.view");
  const params = await searchParams;
  const status = params.status ?? "ALL";

  const [quotations, customers, leads] = await Promise.all([
    prisma.quotation.findMany({
      where: { businessId: tenant.business.id, ...(status === "ALL" ? {} : { status }) },
      include: { customer: true, _count: { select: { items: true, invoices: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.customer.findMany({
      where: { businessId: tenant.business.id, isArchived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.lead.findMany({
      where: { businessId: tenant.business.id, stage: { notIn: ["LOST"] } },
      orderBy: { updatedAt: "desc" },
      take: 40,
      select: { id: true, name: true, valueCents: true, currency: true },
    }),
  ]);

  const selectedLead = params.lead ? leads.find((l) => l.id === params.lead) : null;
  const currency = selectedLead?.currency ?? tenant.business.baseCurrency;

  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Quotations"
        subtitle="Quote in the customer's currency. Accepting a quote unlocks job creation and invoicing."
        actions={
          <a href="#new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={13} /> New quotation
          </a>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <Panel padded={false} className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {["ALL", "DRAFT", "SENT", "ACCEPTED", "DECLINED", "EXPIRED"].map((s) => (
                <Link key={s} href={`/app/quotations?status=${s}`} className={`chip text-[10.5px] ${status === s ? "chip-accent" : ""}`}>
                  {s.toLowerCase()}
                </Link>
              ))}
            </div>
            <span className="numeric text-[11px] text-[var(--faint)]">{quotations.length} documents</span>
          </div>

          {quotations.length === 0 ? (
            <Empty icon="file" title="No quotations" hint="Build one from line items on the right, or from a lead." />
          ) : (
            <Table head={["Number", "Customer", "Status", "Issued", "Total", ""]}>
              {quotations.map((q) => (
                <tr key={q.id}>
                  <td>
                    <Link href={`/app/quotations/${q.id}`} className="numeric font-medium hover:text-[var(--accent)]">
                      {q.number}
                    </Link>
                    <p className="mt-0.5 text-[10px] text-[var(--faint)]">{q._count.items} items</p>
                  </td>
                  <td className="text-[11.5px] text-[var(--muted)]">{q.customer?.name ?? "—"}</td>
                  <td>
                    <Badge value={q.status} />
                  </td>
                  <td className="text-[11px] text-[var(--muted)]">{fmtDate(q.issueDate)}</td>
                  <td className="numeric">{money(q.totalCents, q.currency)}</td>
                  <td className="text-right">
                    {q.status === "ACCEPTED" && q._count.invoices === 0 && (
                      <span className="chip chip-ok text-[9px]">invoice</span>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>

        <Panel className="scroll-mt-20">
          <div id="new" />
          <PanelHead title="New quotation" icon="file" subtitle="Totals are calculated on the server" />
          {(params.error === "items" || params.error === "customer" || params.error === "lead") && (
            <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2 text-[11.5px] text-[var(--danger)]">
              {params.error === "items" ? "Add at least one line item with a description, quantity and price." : "That linked record was not found."}
            </p>
          )}
          <form action={createQuotation} className="space-y-2.5">
            <Field label="Customer">
              <select name="customerId" className="select" defaultValue={params.customer ?? ""}>
                <option value="">No customer yet</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="From lead (optional)">
              <select name="leadId" className="select" defaultValue={params.lead ?? ""}>
                <option value="">None</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} · {money(l.valueCents, l.currency, { compact: true })}
                  </option>
                ))}
              </select>
            </Field>
            <LineItems currency={currency} withTax taxRate={tenant.business.taxRate} />
            <div className="grid grid-cols-2 gap-2.5">
              <SelectField name="currency" label="Currency" defaultValue={currency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
              <Field label="Valid until">
                <input name="validUntil" type="date" className="input" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Discount">
                <input name="discount" className="input" inputMode="decimal" placeholder="0.00" />
              </Field>
              <SelectField
                name="template"
                label="Template"
                options={[
                  { value: "standard", label: "Standard" },
                  { value: "detailed", label: "Detailed scope" },
                  { value: "milestone", label: "Milestone billing" },
                ]}
              />
            </div>
            <Field label="Notes to customer">
              <textarea name="notes" className="textarea" rows={2} placeholder="Scope summary, exclusions…" />
            </Field>
            <Field label="Terms">
              <textarea name="terms" className="textarea" rows={2} defaultValue="50% deposit on acceptance, balance on completion. Prices valid for 14 days." />
            </Field>
            <button className="btn btn-primary w-full" type="submit">
              Create draft quotation
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
