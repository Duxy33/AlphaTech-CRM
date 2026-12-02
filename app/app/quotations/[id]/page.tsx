import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, PageHeader, Panel, PanelHead, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { PrintButton } from "@/components/print-button";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { quotationToInvoice, quotationToJob, updateQuotationStatus } from "@/app/actions/finance";
import { fmtDate } from "@/lib/format";
import { money } from "@/lib/money";

export default async function QuotationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const tenant = await guard("finance.view");

  const quote = await prisma.quotation.findFirst({
    where: { id, businessId: tenant.business.id },
    include: { customer: true, lead: true, items: { orderBy: { sortOrder: "asc" } }, invoices: true },
  });

  if (!quote) notFound();

  return (
    <div>
      <div className="no-print">
        <PageHeader
          eyebrow="Quotation"
          title={quote.number}
          subtitle={`${quote.customer?.name ?? quote.lead?.name ?? "No customer"} · issued ${fmtDate(quote.issueDate)}`}
          actions={
            <>
              <PrintButton />
              <form action={updateQuotationStatus}>
                <input type="hidden" name="id" value={quote.id} />
                <input type="hidden" name="status" value="SENT" />
                <button className="btn btn-sm" type="submit" disabled={quote.status !== "DRAFT"}>
                  Mark sent
                </button>
              </form>
              <form action={updateQuotationStatus}>
                <input type="hidden" name="id" value={quote.id} />
                <input type="hidden" name="status" value="DECLINED" />
                <button className="btn btn-sm" type="submit" disabled={quote.status === "ACCEPTED"}>
                  Mark declined
                </button>
              </form>
              <form action={updateQuotationStatus}>
                <input type="hidden" name="id" value={quote.id} />
                <input type="hidden" name="status" value="ACCEPTED" />
                <button className="btn btn-primary btn-sm" type="submit" disabled={quote.status === "ACCEPTED"}>
                  <Icon name="check" size={13} /> Accept
                </button>
              </form>
            </>
          }
        />
      </div>

      {error === "notaccepted" && (
        <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--warn)_35%,transparent)] p-2.5 text-[12px] text-[var(--warn)]">
          Mark the quotation as accepted before invoicing it.
        </p>
      )}

      <div className="grid gap-3 xl:grid-cols-[1.6fr_1fr]">
        <Panel className="print-doc p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
            <div>
              <p className="eyebrow">Quotation</p>
              <p className="numeric mt-1 text-[16px] font-medium">{quote.number}</p>
              <p className="mt-0.5 text-[11px] text-[var(--faint)]">
                Issued {fmtDate(quote.issueDate)} · valid until {fmtDate(quote.validUntil)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[13px] font-medium">{tenant.business.name}</p>
              <p className="mt-0.5 text-[11px] text-[var(--faint)]">{tenant.business.country}</p>
              <div className="mt-1.5 flex justify-end">
                <Badge value={quote.status} />
              </div>
            </div>
          </div>

          <div className="grid gap-4 border-b border-[var(--border)] py-4 sm:grid-cols-2">
            <div>
              <p className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">Prepared for</p>
              <p className="mt-1 text-[12.5px] font-medium">{quote.customer?.name ?? quote.lead?.name ?? "—"}</p>
              <p className="text-[11px] text-[var(--muted)]">
                {quote.customer?.company ?? ""}
                {quote.customer?.phone ? ` · ${quote.customer.phone}` : ""}
              </p>
              {quote.customer?.email && <p className="text-[11px] text-[var(--faint)]">{quote.customer.email}</p>}
            </div>
            <div className="sm:text-right">
              <p className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">Currency / template</p>
              <p className="mt-1 text-[12.5px] font-medium">{quote.currency}</p>
              <p className="text-[11px] text-[var(--muted)]">{quote.template} template</p>
            </div>
          </div>

          <div className="py-4">
            <Table head={["Description", "Qty", "Unit", "Total"]}>
              {quote.items.map((item) => (
                <tr key={item.id}>
                  <td className="max-w-[280px]">{item.description}</td>
                  <td className="numeric text-[var(--muted)]">{item.quantity}</td>
                  <td className="numeric text-[var(--muted)]">{money(item.unitPriceCents, quote.currency)}</td>
                  <td className="numeric">{money(item.totalCents, quote.currency)}</td>
                </tr>
              ))}
            </Table>
          </div>

          <div className="ml-auto max-w-[280px] space-y-1.5 border-t border-[var(--border)] pt-4 text-[12px]">
            <div className="flex justify-between text-[var(--muted)]">
              <span>Subtotal</span>
              <span className="numeric">{money(quote.subtotalCents, quote.currency)}</span>
            </div>
            {quote.discountCents > 0 && (
              <div className="flex justify-between text-[var(--muted)]">
                <span>Discount</span>
                <span className="numeric">− {money(quote.discountCents, quote.currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-[var(--muted)]">
              <span>Tax</span>
              <span className="numeric">{money(quote.taxCents, quote.currency)}</span>
            </div>
            <div className="flex justify-between border-t border-[var(--border-strong)] pt-2 text-[14px] font-medium">
              <span>Total</span>
              <span className="numeric" style={{ color: "var(--accent)" }}>
                {money(quote.totalCents, quote.currency)}
              </span>
            </div>
          </div>

          {quote.notes && (
            <div className="mt-6 border-t border-[var(--border)] pt-4">
              <p className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">Notes</p>
              <p className="mt-1 whitespace-pre-wrap text-[11.5px] leading-relaxed text-[var(--muted)]">{quote.notes}</p>
            </div>
          )}
          {quote.terms && (
            <div className="mt-3">
              <p className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">Terms</p>
              <p className="mt-1 whitespace-pre-wrap text-[11.5px] leading-relaxed text-[var(--muted)]">{quote.terms}</p>
            </div>
          )}
        </Panel>

        <div className="no-print space-y-3">
          <Panel>
            <PanelHead title="Next steps" subtitle="Quote → job → invoice" />
            <div className="space-y-2.5">
              {quote.invoices.length > 0 ? (
                quote.invoices.map((inv) => (
                  <Link key={inv.id} href={`/app/invoices/${inv.id}`} className="btn w-full justify-between">
                    <span className="numeric">{inv.number}</span>
                    <span>{money(inv.totalCents, inv.currency)}</span>
                  </Link>
                ))
              ) : (
                <form action={quotationToInvoice} className="space-y-2">
                  <input type="hidden" name="id" value={quote.id} />
                  <label className="block">
                    <span className="label">Payment terms (days)</span>
                    <input name="dueDays" type="number" min={0} max={120} defaultValue={14} className="input" />
                  </label>
                  <button className="btn w-full" type="submit" disabled={quote.status !== "ACCEPTED"}>
                    <Icon name="receipt" size={13} /> Create invoice
                  </button>
                </form>
              )}
              <form action={quotationToJob} className="space-y-2 border-t border-[var(--border)] pt-2.5">
                <input type="hidden" name="id" value={quote.id} />
                <label className="block">
                  <span className="label">Schedule start</span>
                  <input name="scheduledStart" type="datetime-local" className="input" />
                </label>
                <button className="btn w-full" type="submit">
                  <Icon name="briefcase" size={13} /> Create job
                </button>
              </form>
            </div>
            {quote.status !== "ACCEPTED" && (
              <p className="mt-2.5 text-[10.5px] leading-relaxed text-[var(--faint)]">
                Invoicing requires an accepted quotation. Jobs can be scheduled at any stage.
              </p>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Document details" />
            <dl className="space-y-2 text-[11.5px]">
              {[
                ["Lead", quote.lead?.name],
                ["Customer", quote.customer?.name],
                ["Accepted", quote.acceptedAt ? fmtDate(quote.acceptedAt) : null],
                ["Invoices", quote.invoices.length ? String(quote.invoices.length) : null],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-[var(--border)] pb-1.5 last:border-0">
                  <dt className="text-[10px] uppercase tracking-[0.08em] text-[var(--faint)]">{k}</dt>
                  <dd className="text-[var(--muted)]">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex gap-2">
              {quote.customer && (
                <Link href={`/app/customers/${quote.customer.id}`} className="btn btn-sm flex-1">
                  Customer
                </Link>
              )}
              <Link href="/app/quotations" className="btn btn-sm">
                All quotes
              </Link>
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Send to customer" icon="mail" />
            <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">
              External email delivery requires a configured communication provider. Until then, use
              print / save PDF and send it from your own email — the record stays marked as sent here
              only when you set that status yourself.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
