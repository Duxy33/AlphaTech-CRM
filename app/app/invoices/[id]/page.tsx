import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { PrintButton } from "@/components/print-button";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { markInvoiceSent, recordPayment, voidInvoice } from "@/app/actions/finance";
import { effectiveInvoiceStatus, outstandingCents } from "@/lib/finance";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { PAYMENT_METHODS, money, paymentMethodLabel } from "@/lib/money";

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const tenant = await guard("finance.view");

  const invoice = await prisma.invoice.findFirst({
    where: { id, businessId: tenant.business.id },
    include: {
      customer: true,
      job: true,
      quotation: true,
      items: { orderBy: { sortOrder: "asc" } },
      payments: { orderBy: { receivedAt: "desc" } },
    },
  });

  if (!invoice) notFound();

  const status = effectiveInvoiceStatus(invoice);
  const balance = outstandingCents(invoice);

  return (
    <div>
      <div className="no-print">
        <PageHeader
          eyebrow="Invoice"
          title={invoice.number}
          subtitle={`${invoice.customer?.name ?? "No customer"} · due ${fmtDate(invoice.dueDate)}`}
          actions={
            <>
              <Badge value={status} />
              <PrintButton />
              {invoice.status === "DRAFT" && (
                <form action={markInvoiceSent}>
                  <input type="hidden" name="id" value={invoice.id} />
                  <button className="btn btn-sm" type="submit">
                    Issue invoice
                  </button>
                </form>
              )}
              {invoice.amountPaidCents === 0 && invoice.status !== "VOID" && (
                <form action={voidInvoice}>
                  <input type="hidden" name="id" value={invoice.id} />
                  <button className="btn btn-danger btn-sm" type="submit">
                    Void
                  </button>
                </form>
              )}
            </>
          }
        />
      </div>

      {error === "paid" && (
        <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2.5 text-[12px] text-[var(--danger)]">
          An invoice with recorded payments cannot be voided.
        </p>
      )}
      {error === "exceeds" && (
        <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2.5 text-[12px] text-[var(--danger)]">
          A payment cannot exceed the outstanding balance.
        </p>
      )}

      <div className="grid gap-3 xl:grid-cols-[1.6fr_1fr]">
        <Panel className="print-doc p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
            <div>
              <p className="eyebrow">Invoice</p>
              <p className="numeric mt-1 text-[16px] font-medium">{invoice.number}</p>
              <p className="mt-0.5 text-[11px] text-[var(--faint)]">
                Issued {fmtDate(invoice.issueDate)} · due {fmtDate(invoice.dueDate)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[13px] font-medium">{tenant.business.name}</p>
              <p className="mt-0.5 text-[11px] text-[var(--faint)]">{tenant.business.country}</p>
              <div className="mt-1.5 flex justify-end">
                <Badge value={status} />
              </div>
            </div>
          </div>

          <div className="grid gap-4 border-b border-[var(--border)] py-4 sm:grid-cols-2">
            <div>
              <p className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">Billed to</p>
              <p className="mt-1 text-[12.5px] font-medium">{invoice.customer?.name ?? "—"}</p>
              <p className="text-[11px] text-[var(--muted)]">
                {invoice.customer?.company ?? ""}
                {invoice.customer?.address ? ` · ${invoice.customer.address}` : ""}
              </p>
              {invoice.customer?.email && <p className="text-[11px] text-[var(--faint)]">{invoice.customer.email}</p>}
            </div>
            <div className="sm:text-right">
              <p className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">Job / quotation</p>
              <p className="mt-1 text-[12px] font-medium">{invoice.job?.title ?? "—"}</p>
              {invoice.quotation && (
                <Link href={`/app/quotations/${invoice.quotation.id}`} className="text-[11px] text-[var(--accent)]">
                  {invoice.quotation.number}
                </Link>
              )}
            </div>
          </div>

          <div className="py-4">
            <Table head={["Description", "Qty", "Unit", "Total"]}>
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <td className="max-w-[280px]">{item.description}</td>
                  <td className="numeric text-[var(--muted)]">{item.quantity}</td>
                  <td className="numeric text-[var(--muted)]">{money(item.unitPriceCents, invoice.currency)}</td>
                  <td className="numeric">{money(item.totalCents, invoice.currency)}</td>
                </tr>
              ))}
            </Table>
          </div>

          <div className="ml-auto max-w-[300px] space-y-1.5 border-t border-[var(--border)] pt-4 text-[12px]">
            <div className="flex justify-between text-[var(--muted)]">
              <span>Subtotal</span>
              <span className="numeric">{money(invoice.subtotalCents, invoice.currency)}</span>
            </div>
            {invoice.discountCents > 0 && (
              <div className="flex justify-between text-[var(--muted)]">
                <span>Discount</span>
                <span className="numeric">− {money(invoice.discountCents, invoice.currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-[var(--muted)]">
              <span>Tax</span>
              <span className="numeric">{money(invoice.taxCents, invoice.currency)}</span>
            </div>
            <div className="flex justify-between border-t border-[var(--border)] pt-1.5 font-medium">
              <span>Total</span>
              <span className="numeric">{money(invoice.totalCents, invoice.currency)}</span>
            </div>
            <div className="flex justify-between text-[var(--ok)]">
              <span>Paid</span>
              <span className="numeric">− {money(invoice.amountPaidCents, invoice.currency)}</span>
            </div>
            <div className="flex justify-between border-t border-[var(--border-strong)] pt-2 text-[14px] font-medium">
              <span>Balance due</span>
              <span className="numeric" style={{ color: balance > 0 ? "var(--accent)" : "var(--ok)" }}>
                {money(balance, invoice.currency)}
              </span>
            </div>
          </div>

          {invoice.notes && (
            <div className="mt-6 border-t border-[var(--border)] pt-4">
              <p className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">Payment notes</p>
              <p className="mt-1 whitespace-pre-wrap text-[11.5px] leading-relaxed text-[var(--muted)]">{invoice.notes}</p>
            </div>
          )}
        </Panel>

        <div className="no-print space-y-3">
          <Panel>
            <PanelHead title="Record a payment" subtitle="Creates an audited payment record and updates the balance" icon="wallet" />
            {balance <= 0 ? (
              <div className="rounded-lg border border-[color-mix(in_srgb,var(--ok)_30%,transparent)] bg-[color-mix(in_srgb,var(--ok)_8%,transparent)] p-3 text-[12px]">
                <p className="flex items-center gap-1.5 font-medium" style={{ color: "var(--ok)" }}>
                  <Icon name="check" size={13} /> Fully paid
                </p>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  {money(invoice.amountPaidCents, invoice.currency)} recorded against {money(invoice.totalCents, invoice.currency)}.
                </p>
              </div>
            ) : invoice.status === "VOID" || invoice.status === "DRAFT" ? (
              <p className="text-[11.5px] text-[var(--muted)]">
                {invoice.status === "DRAFT" ? "Issue this invoice before recording payments." : "Void invoices cannot receive payments."}
              </p>
            ) : (
              <form action={recordPayment} className="space-y-2.5">
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <Field label={`Amount (${invoice.currency}) — balance ${money(balance, invoice.currency)}`}>
                  <input name="amount" className="input" inputMode="decimal" defaultValue={(balance / 100).toFixed(2)} required />
                </Field>
                <SelectField name="method" label="Method" options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))} />
                <Field label="Reference / receipt">
                  <input name="reference" className="input" placeholder="EcoCash ref, bank ref…" />
                </Field>
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Received">
                    <input name="receivedAt" type="date" className="input" />
                  </Field>
                  <Field label="Rate to base" hint={invoice.currency === tenant.business.baseCurrency ? "Same currency · 1" : "Recorded on the payment"}>
                    <input name="exchangeRate" className="input" inputMode="decimal" defaultValue="1" />
                  </Field>
                </div>
                <button className="btn btn-primary w-full" type="submit">
                  Confirm payment received
                </button>
                <p className="text-[10px] leading-relaxed text-[var(--faint)]">
                  Only record a payment once you have confirmed it. The record stores who confirmed it and when.
                </p>
              </form>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Payments" subtitle={`${invoice.payments.length} recorded`} />
            {invoice.payments.length === 0 ? (
              <p className="text-[11.5px] text-[var(--faint)]">No payments yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {invoice.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-2 text-[11.5px]">
                    <div>
                      <p>{paymentMethodLabel(p.method)}</p>
                      <p className="text-[9.5px] text-[var(--faint)]">
                        {fmtDateTime(p.receivedAt)} · {p.reference ?? "no reference"}
                      </p>
                    </div>
                    <span className="numeric" style={{ color: "var(--ok)" }}>
                      {money(p.amountCents, p.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Links" />
            <div className="flex flex-wrap gap-2">
              {invoice.customer && (
                <Link href={`/app/customers/${invoice.customer.id}`} className="btn btn-sm">
                  Customer
                </Link>
              )}
              {invoice.job && (
                <Link href={`/app/jobs/${invoice.job.id}`} className="btn btn-sm">
                  Job
                </Link>
              )}
              <Link href="/app/invoices" className="btn btn-sm">
                All invoices
              </Link>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
