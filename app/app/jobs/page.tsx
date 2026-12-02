import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, Progress, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createJob } from "@/app/actions/operations";
import { fmtDate } from "@/lib/format";
import { CURRENCIES, money } from "@/lib/money";
import { JOB_STATUSES } from "@/lib/catalog";

export const metadata = { title: "Jobs" };

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; error?: string }>;
}) {
  const tenant = await guard("ops.view");
  const params = await searchParams;
  const status = params.status ?? "OPEN";

  const [jobs, customers, projects, members] = await Promise.all([
    prisma.job.findMany({
      where: {
        businessId: tenant.business.id,
        ...(status === "ALL" ? {} : status === "OPEN" ? { status: { notIn: ["COMPLETED", "CANCELLED"] } } : { status }),
      },
      include: { customer: true, _count: { select: { tasks: true, invoices: true } } },
      orderBy: [{ scheduledStart: "asc" }],
      take: 100,
    }),
    prisma.customer.findMany({
      where: { businessId: tenant.business.id, isArchived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.project.findMany({
      where: { businessId: tenant.business.id, status: { not: "COMPLETED" } },
      select: { id: true, name: true },
    }),
    prisma.membership.findMany({
      where: { businessId: tenant.business.id, isActive: true },
      include: { user: { select: { id: true, name: true } } },
    }),
  ]);

  const totalValue = jobs.reduce((s, j) => s + (j.currency === tenant.business.baseCurrency ? j.contractValueCents : 0), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Jobs"
        subtitle="Every job carries its customer, schedule, value, invoices and costs — so profitability can be trusted."
        actions={
          <a href="#new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={13} /> New job
          </a>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.75fr_1fr]">
        <Panel padded={false} className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {["OPEN", ...JOB_STATUSES, "ALL"].map((s) => (
                <Link key={s} href={`/app/jobs?status=${s}`} className={`chip text-[10.5px] ${status === s ? "chip-accent" : ""}`}>
                  {s === "OPEN" ? "Active" : s === "ALL" ? "All" : s.replaceAll("_", " ").toLowerCase()}
                </Link>
              ))}
            </div>
            <span className="numeric text-[11px] text-[var(--faint)]">
              {money(totalValue, tenant.business.baseCurrency, { compact: true })} in base currency
            </span>
          </div>

          {jobs.length === 0 ? (
            <Empty icon="briefcase" title="No jobs in this view" hint="Create a job manually, or from an accepted quotation." />
          ) : (
            <Table head={["Job", "Customer", "Status", "Schedule", "Progress", "Value"]}>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td>
                    <Link href={`/app/jobs/${j.id}`} className="font-medium hover:text-[var(--accent)]">
                      {j.title}
                    </Link>
                    <p className="mt-0.5 text-[10px] text-[var(--faint)]">
                      {j.priority.toLowerCase()} priority · {j._count.tasks} tasks · {j._count.invoices} invoices
                    </p>
                  </td>
                  <td className="text-[11.5px] text-[var(--muted)]">{j.customer?.name ?? "—"}</td>
                  <td>
                    <Badge value={j.status} />
                  </td>
                  <td className="text-[11px] text-[var(--muted)]">{fmtDate(j.scheduledStart)}</td>
                  <td className="w-[100px]">
                    <div className="flex items-center gap-1.5">
                      <Progress value={j.progress} />
                      <span className="numeric text-[10px] text-[var(--faint)]">{j.progress}%</span>
                    </div>
                  </td>
                  <td className="numeric">{money(j.contractValueCents, j.currency, { compact: true })}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>

        <Panel className="scroll-mt-20">
          <div id="new" />
          <PanelHead title="Create a job" icon="briefcase" subtitle="Schedule the work and set the contract value" />
          {params.error && (
            <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2 text-[11.5px] text-[var(--danger)]">
              {params.error === "title" ? "A job title is required." : "That linked record was not found."}
            </p>
          )}
          <form action={createJob} className="space-y-2.5">
            <Field label="Job title">
              <input name="title" required className="input" placeholder="Borehole pump replacement" />
            </Field>
            <Field label="Customer">
              <select name="customerId" className="select" defaultValue="">
                <option value="">No customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Project (optional)">
              <select name="projectId" className="select" defaultValue="">
                <option value="">Standalone job</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Start">
                <input name="scheduledStart" type="datetime-local" className="input" />
              </Field>
              <Field label="End">
                <input name="scheduledEnd" type="datetime-local" className="input" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Contract value">
                <input name="contractValue" className="input" inputMode="decimal" placeholder="1800.00" />
              </Field>
              <SelectField name="currency" label="Currency" defaultValue={tenant.business.baseCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <SelectField name="status" label="Status" options={JOB_STATUSES.slice(0, 3).map((s) => ({ value: s, label: s.replaceAll("_", " ").toLowerCase() }))} />
              <SelectField
                name="priority"
                label="Priority"
                options={[
                  { value: "LOW", label: "Low" },
                  { value: "NORMAL", label: "Normal" },
                  { value: "HIGH", label: "High" },
                  { value: "URGENT", label: "Urgent" },
                ]}
              />
            </div>
            <Field label="Site address">
              <input name="address" className="input" placeholder="Stand 42, Borrowdale" />
            </Field>
            <Field label="Manager">
              <select name="managerId" className="select" defaultValue={tenant.user.id}>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Scope notes">
              <textarea name="description" className="textarea" rows={2} placeholder="Access, materials, crew…" />
            </Field>
            <button className="btn btn-primary w-full" type="submit">
              Create job
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
