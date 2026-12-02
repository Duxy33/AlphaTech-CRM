import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, Progress, SelectField, Stat, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createTask, toggleTask, updateJob } from "@/app/actions/operations";
import { effectiveInvoiceStatus, outstandingCents } from "@/lib/finance";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { money } from "@/lib/money";
import { JOB_STATUSES } from "@/lib/catalog";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tenant = await guard("ops.view");

  const job = await prisma.job.findFirst({
    where: { id, businessId: tenant.business.id },
    include: {
      customer: true,
      project: true,
      tasks: { orderBy: { createdAt: "asc" } },
      invoices: { orderBy: { issueDate: "desc" } },
      expenses: { orderBy: { date: "desc" } },
      reviews: true,
    },
  });

  if (!job) notFound();

  const invoiced = job.invoices.reduce((s, i) => s + i.totalCents, 0);
  const paid = job.invoices.reduce((s, i) => s + i.amountPaidCents, 0);
  const expenses = job.expenses.reduce((s, e) => s + e.amountCents, 0);
  const revenue = paid || invoiced;
  const margin = revenue - expenses;
  const marginPct = revenue > 0 ? Math.round((margin / revenue) * 100) : null;
  const outstanding = job.invoices.reduce((s, i) => s + outstandingCents(i), 0);
  const members = await prisma.membership.findMany({
    where: { businessId: tenant.business.id, isActive: true },
    include: { user: { select: { id: true, name: true } } },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Job"
        title={job.title}
        subtitle={[job.customer?.name, job.address, job.project?.name].filter(Boolean).join(" · ")}
        actions={
          <>
            <Link href={`/app/invoices?job=${job.id}#new`} className="btn btn-sm">
              <Icon name="receipt" size={13} /> Invoice
            </Link>
            <Link href={`/app/expenses?job=${job.id}#new`} className="btn btn-primary btn-sm">
              Add expense
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Contract value" value={money(job.contractValueCents, job.currency)} hint={`${job.status.toLowerCase()} · ${job.priority.toLowerCase()} priority`} tone="accent" icon="briefcase" />
        <Stat label="Invoiced" value={money(invoiced, job.currency)} hint={`${money(paid, job.currency)} collected`} icon="receipt" />
        <Stat label="Costs" value={money(expenses, job.currency)} hint={`${job.expenses.length} expense records`} icon="chart" />
        <Stat
          label="Margin"
          value={revenue ? money(margin, job.currency) : "—"}
          hint={marginPct === null ? "No revenue recorded yet" : `${marginPct}% of invoiced revenue`}
          tone={marginPct !== null && marginPct < 15 ? "danger" : "ok"}
          icon="pie"
        />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-3">
          <Panel>
            <PanelHead title="Progress and status" subtitle="Completion triggers review and automation follow-ups" />
            <div className="mb-3 flex items-center gap-3">
              <Progress value={job.progress} />
              <span className="numeric text-[11px] text-[var(--faint)]">{job.progress}%</span>
            </div>
            <form action={updateJob} className="grid gap-2.5 sm:grid-cols-2">
              <input type="hidden" name="id" value={job.id} />
              <SelectField
                name="status"
                label="Status"
                defaultValue={job.status}
                options={JOB_STATUSES.map((s) => ({ value: s, label: s.replaceAll("_", " ").toLowerCase() }))}
              />
              <SelectField
                name="priority"
                label="Priority"
                defaultValue={job.priority}
                options={[
                  { value: "LOW", label: "Low" },
                  { value: "NORMAL", label: "Normal" },
                  { value: "HIGH", label: "High" },
                  { value: "URGENT", label: "Urgent" },
                ]}
              />
              <Field label="Progress %">
                <input name="progress" type="number" min={0} max={100} defaultValue={job.progress} className="input" />
              </Field>
              <Field label="Scheduled start">
                <input
                  name="scheduledStart"
                  type="datetime-local"
                  defaultValue={job.scheduledStart ? new Date(job.scheduledStart.getTime() - job.scheduledStart.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""}
                  className="input"
                />
              </Field>
              <Field label="Scheduled end">
                <input
                  name="scheduledEnd"
                  type="datetime-local"
                  defaultValue={job.scheduledEnd ? new Date(job.scheduledEnd.getTime() - job.scheduledEnd.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""}
                  className="input"
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Scope notes">
                  <textarea name="description" defaultValue={job.description ?? ""} className="textarea" rows={3} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <button className="btn btn-primary w-full" type="submit">
                  Save job
                </button>
              </div>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="Tasks" subtitle={`${job.tasks.filter((t) => t.status !== "DONE").length} open`} />
            {job.tasks.length === 0 ? (
              <Empty icon="check" title="No tasks" hint="Break the job into steps for the crew." />
            ) : (
              <ul className="space-y-1.5">
                {job.tasks.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-2.5 py-2">
                    <form action={toggleTask}>
                      <input type="hidden" name="id" value={t.id} />
                      <button
                        className={`flex h-4 w-4 items-center justify-center rounded-[4px] border ${
                          t.status === "DONE"
                            ? "border-[var(--ok)] bg-[color-mix(in_srgb,var(--ok)_22%,transparent)] text-[var(--ok)]"
                            : "border-[var(--border-strong)] text-transparent"
                        }`}
                        type="submit"
                        aria-label="Toggle task"
                      >
                        <Icon name="check" size={9} />
                      </button>
                    </form>
                    <span className={`flex-1 text-[11.5px] ${t.status === "DONE" ? "text-[var(--faint)] line-through" : ""}`}>
                      {t.title}
                    </span>
                    {t.dueAt && <span className="text-[9.5px] text-[var(--faint)]">{fmtDate(t.dueAt)}</span>}
                  </li>
                ))}
              </ul>
            )}
            <form action={createTask} className="mt-3 flex gap-2 border-t border-[var(--border)] pt-3">
              <input type="hidden" name="jobId" value={job.id} />
              <input name="title" required className="input h-8 flex-1 text-[12px]" placeholder="Add a task…" />
              <input name="dueAt" type="date" className="input h-8 w-[130px] text-[11px]" />
              <button className="btn btn-sm h-8" type="submit">
                Add
              </button>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="Invoices on this job" subtitle="Balances stay in the invoice currency" />
            {job.invoices.length === 0 ? (
              <Empty icon="receipt" title="No invoices yet" hint="Invoice this job to start collecting." />
            ) : (
              <Table head={["Invoice", "Issued", "Status", "Total", "Balance"]}>
                {job.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <Link href={`/app/invoices/${inv.id}`} className="numeric font-medium hover:text-[var(--accent)]">
                        {inv.number}
                      </Link>
                    </td>
                    <td className="text-[11px] text-[var(--muted)]">{fmtDate(inv.issueDate)}</td>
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
            {outstanding > 0 && (
              <p className="mt-3 text-[11px] text-[var(--faint)]">
                Outstanding on this job: <strong className="text-[var(--warn)]">{money(outstanding, job.currency)}</strong>
              </p>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Details" />
            <dl className="space-y-2 text-[12px]">
              {[
                ["Customer", job.customer?.name],
                ["Project", job.project?.name],
                ["Site", job.address],
                ["Scheduled", job.scheduledStart ? fmtDateTime(job.scheduledStart) : null],
                ["Completed", job.completedAt ? fmtDate(job.completedAt) : null],
                ["Currency", job.currency],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-[var(--border)] pb-2 last:border-0">
                  <dt className="text-[10px] uppercase tracking-[0.08em] text-[var(--faint)]">{k}</dt>
                  <dd className="text-right text-[var(--muted)]">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex gap-2">
              {job.customer && (
                <Link href={`/app/customers/${job.customer.id}`} className="btn btn-sm flex-1">
                  Customer
                </Link>
              )}
              <Link href="/app/jobs" className="btn btn-sm">
                All jobs
              </Link>
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Costs" subtitle="Expenses recorded against this job" action={<Link href={`/app/expenses?job=${job.id}#new`} className="btn btn-ghost btn-sm">Add</Link>} />
            {job.expenses.length === 0 ? (
              <Empty icon="chart" title="No costs yet" hint="Materials and labour recorded here drive the margin figure." />
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {job.expenses.map((e) => (
                  <li key={e.id} className="flex items-center justify-between py-2 text-[11.5px]">
                    <div>
                      <p>{e.description}</p>
                      <p className="text-[9.5px] text-[var(--faint)]">
                        {e.category.toLowerCase()} · {fmtDate(e.date)}
                      </p>
                    </div>
                    <span className="numeric">{money(e.amountCents, e.currency)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Manager" />
            <p className="text-[12px]">{members.find((m) => m.userId === job.managerId)?.user.name ?? "Unassigned"}</p>
            <Link href="/app/employees" className="btn btn-sm mt-3 w-full">
              Team directory
            </Link>
          </Panel>

          {job.reviews.length > 0 && (
            <Panel>
              <PanelHead title="Customer review" />
              {job.reviews.map((r) => (
                <div key={r.id} className="rounded-lg bg-[var(--panel)] p-2.5">
                  <div className="flex gap-0.5 text-[var(--accent)]">
                    {Array.from({ length: r.rating }).map((_, i) => (
                      <Icon key={i} name="star" size={10} />
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--muted)]">{r.comment}</p>
                  <Badge value={r.status} />
                </div>
              ))}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
