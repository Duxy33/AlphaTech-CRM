import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField, Stat, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { archiveCustomer, createActivity, updateCustomer } from "@/app/actions/crm";
import { effectiveInvoiceStatus, outstandingCents } from "@/lib/finance";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { money } from "@/lib/money";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tenant = await guard("crm.view");
  const businessId = tenant.business.id;

  const customer = await prisma.customer.findFirst({
    where: { id, businessId },
    include: {
      jobs: { orderBy: { createdAt: "desc" }, take: 10 },
      invoices: { orderBy: { issueDate: "desc" } },
      quotations: { orderBy: { issueDate: "desc" }, take: 6 },
      leads: { orderBy: { createdAt: "desc" }, take: 5 },
      reviews: { orderBy: { createdAt: "desc" }, take: 3 },
      conversations: { orderBy: { lastMessageAt: "desc" }, take: 4 },
      payments: { orderBy: { receivedAt: "desc" }, take: 6 },
    },
  });

  if (!customer) notFound();

  const balances = new Map<string, number>();
  let invoicedByCurrency = new Map<string, number>();
  for (const inv of customer.invoices) {
    const due = outstandingCents(inv);
    if (due > 0) balances.set(inv.currency, (balances.get(inv.currency) ?? 0) + due);
    invoicedByCurrency.set(inv.currency, (invoicedByCurrency.get(inv.currency) ?? 0) + inv.totalCents);
  }
  const openJobs = customer.jobs.filter((j) => !["COMPLETED", "CANCELLED"].includes(j.status));
  const loyalty = customer.reviews.length
    ? Math.round(customer.reviews.reduce((s, r) => s + r.rating, 0) / customer.reviews.length)
    : null;

  return (
    <div>
      <PageHeader
        eyebrow="Customer"
        title={customer.name}
        subtitle={[customer.company, customer.city, customer.country].filter(Boolean).join(" · ")}
        actions={
          <>
            <form action={archiveCustomer}>
              <input type="hidden" name="id" value={customer.id} />
              <button className="btn btn-sm" type="submit">
                {customer.isArchived ? "Restore" : "Archive"}
              </button>
            </form>
            <Link href={`/app/quotations?customer=${customer.id}#new`} className="btn btn-sm">
              <Icon name="file" size={13} /> Quote
            </Link>
            <Link href={`/app/invoices?customer=${customer.id}#new`} className="btn btn-primary btn-sm">
              Invoice
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Open jobs" value={String(openJobs.length)} hint={`${customer.jobs.length} total jobs`} icon="briefcase" />
        <Stat
          label="Quoted"
          value={
            customer.quotations.length
              ? money(customer.quotations[0].totalCents, customer.quotations[0].currency, { compact: true })
              : "—"
          }
          hint={`${customer.quotations.length} quotations`}
          icon="file"
        />
        <Stat
          label="Outstanding"
          value={
            balances.size
              ? [...balances.entries()].map(([c, a]) => money(a, c, { compact: true })).join(" + ")
              : money(0, tenant.business.baseCurrency)
          }
          hint={balances.size ? "Across the currencies shown" : "No unpaid invoices"}
          tone={balances.size ? "danger" : "ok"}
          icon="wallet"
        />
        <Stat
          label="Rating"
          value={loyalty ? `${loyalty.toFixed(1)} / 5` : "—"}
          hint={customer.reviews.length ? `${customer.reviews.length} reviews` : "No reviews yet"}
          icon="star"
        />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-3">
          <Panel>
            <PanelHead
              title="Jobs"
              subtitle="Work delivered for this customer"
              action={
                <Link href="/app/jobs#new" className="btn btn-ghost btn-sm">
                  New job
                </Link>
              }
            />
            {customer.jobs.length === 0 ? (
              <Empty icon="briefcase" title="No jobs yet" hint="Jobs created for this customer will be listed here." />
            ) : (
              <Table head={["Job", "Status", "Scheduled", "Value"]}>
                {customer.jobs.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <Link href={`/app/jobs/${j.id}`} className="font-medium hover:text-[var(--accent)]">
                        {j.title}
                      </Link>
                    </td>
                    <td>
                      <Badge value={j.status} />
                    </td>
                    <td className="text-[11.5px] text-[var(--muted)]">{fmtDate(j.scheduledStart)}</td>
                    <td className="numeric">{money(j.contractValueCents, j.currency)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Invoices" subtitle="Outstanding balances stay per currency" />
            {customer.invoices.length === 0 ? (
              <Empty icon="receipt" title="No invoices" hint="Create an invoice from a quotation or directly." />
            ) : (
              <Table head={["Invoice", "Issued", "Status", "Total", "Balance"]}>
                {customer.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <Link href={`/app/invoices/${inv.id}`} className="numeric font-medium hover:text-[var(--accent)]">
                        {inv.number}
                      </Link>
                    </td>
                    <td className="text-[11.5px] text-[var(--muted)]">{fmtDate(inv.issueDate)}</td>
                    <td>
                      <Badge value={effectiveInvoiceStatus(inv)} />
                    </td>
                    <td className="numeric">{money(inv.totalCents, inv.currency)}</td>
                    <td className="numeric" style={{ color: outstandingCents(inv) > 0 ? "var(--warn)" : "var(--ok)" }}>
                      {money(outstandingCents(inv), inv.currency)}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Recent payments" subtitle="Recorded against this customer's invoices" />
            {customer.payments.length === 0 ? (
              <Empty icon="wallet" title="No payments recorded" />
            ) : (
              <Table head={["Date", "Method", "Reference", "Amount"]}>
                {customer.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="text-[11.5px] text-[var(--muted)]">{fmtDate(p.receivedAt)}</td>
                    <td className="text-[11.5px]">{p.method.replaceAll("_", " ").toLowerCase()}</td>
                    <td className="text-[11px] text-[var(--faint)]">{p.reference ?? "—"}</td>
                    <td className="numeric">{money(p.amountCents, p.currency)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Contact details" icon="users" />
            <dl className="space-y-2.5 text-[12px]">
              {[
                ["Phone", customer.phone],
                ["Email", customer.email],
                ["Address", customer.address],
                ["Tags", customer.tags],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-[var(--border)] pb-2 last:border-0">
                  <dt className="text-[10.5px] uppercase tracking-[0.08em] text-[var(--faint)]">{k}</dt>
                  <dd className="text-right text-[var(--muted)]">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            {customer.notes && (
              <p className="mt-3 rounded-lg bg-[var(--panel)] p-2.5 text-[11.5px] leading-relaxed text-[var(--muted)]">
                {customer.notes}
              </p>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Log an activity" subtitle="Schedules a follow-up" />
            <form action={createActivity} className="space-y-2.5">
              <input type="hidden" name="customerId" value={customer.id} />
              <Field label="Subject">
                <input name="subject" required className="input" placeholder="Call about final payment" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <SelectField
                  name="type"
                  label="Type"
                  options={[
                    { value: "CALL", label: "Call" },
                    { value: "EMAIL", label: "Email" },
                    { value: "MEETING", label: "Meeting" },
                    { value: "TASK", label: "Task" },
                    { value: "FOLLOW_UP", label: "Follow-up" },
                  ]}
                />
                <Field label="Due">
                  <input name="dueAt" type="datetime-local" className="input" />
                </Field>
              </div>
              <button className="btn w-full" type="submit">
                Add activity
              </button>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="Edit customer" />
            <form action={updateCustomer} className="space-y-2.5">
              <input type="hidden" name="id" value={customer.id} />
              <Field label="Name">
                <input name="name" defaultValue={customer.name} required className="input" />
              </Field>
              <Field label="Company">
                <input name="company" defaultValue={customer.company ?? ""} className="input" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Phone">
                  <input name="phone" defaultValue={customer.phone ?? ""} className="input" />
                </Field>
                <Field label="Email">
                  <input name="email" defaultValue={customer.email ?? ""} className="input" />
                </Field>
              </div>
              <Field label="Address">
                <input name="address" defaultValue={customer.address ?? ""} className="input" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="City">
                  <input name="city" defaultValue={customer.city ?? ""} className="input" />
                </Field>
                <Field label="Tags">
                  <input name="tags" defaultValue={customer.tags ?? ""} className="input" />
                </Field>
              </div>
              <Field label="Notes">
                <textarea name="notes" defaultValue={customer.notes ?? ""} className="textarea" rows={3} />
              </Field>
              <button className="btn w-full" type="submit">
                Save changes
              </button>
            </form>
          </Panel>

          {customer.conversations.length > 0 && (
            <Panel>
              <PanelHead title="Conversations" />
              <ul className="space-y-1.5">
                {customer.conversations.map((c) => (
                  <li key={c.id}>
                    <Link href={`/app/inbox?c=${c.id}`} className="flex items-center justify-between rounded-lg p-2 text-[11.5px] hover:bg-[var(--panel)]">
                      <span className="truncate">{c.subject}</span>
                      <span className="text-[10px] text-[var(--faint)]">{fmtDateTime(c.lastMessageAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
