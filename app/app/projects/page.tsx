import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, Progress, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createProject, updateProjectStatus } from "@/app/actions/operations";
import { fmtDate } from "@/lib/format";
import { CURRENCIES, money } from "@/lib/money";

export const metadata = { title: "Projects" };

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const tenant = await guard("ops.view");
  const params = await searchParams;

  const [projects, customers] = await Promise.all([
    prisma.project.findMany({
      where: { businessId: tenant.business.id },
      include: {
        customer: true,
        jobs: { select: { id: true, status: true, progress: true, contractValueCents: true } },
        _count: { select: { tasks: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customer.findMany({
      where: { businessId: tenant.business.id, isArchived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const totalBudget = projects.reduce(
    (s, p) => s + (p.currency === tenant.business.baseCurrency ? p.budgetCents : 0),
    0
  );

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Projects"
        subtitle="Group related jobs under one budget and timeline — a renovation, a site build, a maintenance contract."
        actions={
          <a href="#new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={13} /> New project
          </a>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Panel className="py-3.5">
              <p className="eyebrow">Projects</p>
              <p className="numeric mt-1.5 text-[22px] font-medium">{projects.length}</p>
            </Panel>
            <Panel className="py-3.5">
              <p className="eyebrow">Active</p>
              <p className="numeric mt-1.5 text-[22px] font-medium" style={{ color: "var(--accent)" }}>
                {projects.filter((p) => p.status === "ACTIVE").length}
              </p>
            </Panel>
            <Panel className="py-3.5">
              <p className="eyebrow">Budget ({tenant.business.baseCurrency})</p>
              <p className="numeric mt-1.5 text-[22px] font-medium">{money(totalBudget, tenant.business.baseCurrency, { compact: true })}</p>
            </Panel>
          </div>

          {projects.length === 0 ? (
            <Panel>
              <Empty icon="layers" title="No projects yet" hint="Create a project, then attach jobs to it so billing and delivery stay grouped." />
            </Panel>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {projects.map((p) => {
                const progress = p.jobs.length
                  ? Math.round(p.jobs.reduce((s, j) => s + j.progress, 0) / p.jobs.length)
                  : 0;
                const value = p.jobs.reduce((s, j) => s + j.contractValueCents, 0);
                return (
                  <Panel key={p.id} className="flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-[13.5px] font-medium">{p.name}</h3>
                        <p className="mt-0.5 text-[10.5px] text-[var(--faint)]">
                          {p.customer?.name ?? "Internal"} · {fmtDate(p.startDate)} → {fmtDate(p.endDate)}
                        </p>
                      </div>
                      <Badge value={p.status} />
                    </div>
                    {p.description && <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-[var(--muted)]">{p.description}</p>}
                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-[10px] text-[var(--faint)]">
                        <span>Delivery progress</span>
                        <span className="numeric">{progress}%</span>
                      </div>
                      <Progress value={progress} />
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3 text-[10.5px]">
                      <div>
                        <p className="text-[var(--faint)]">Budget</p>
                        <p className="numeric mt-0.5">{money(p.budgetCents, p.currency, { compact: true })}</p>
                      </div>
                      <div>
                        <p className="text-[var(--faint)]">Jobs</p>
                        <p className="numeric mt-0.5">{p.jobs.length}</p>
                      </div>
                      <div>
                        <p className="text-[var(--faint)]">Job value</p>
                        <p className="numeric mt-0.5">{money(value, p.currency, { compact: true })}</p>
                      </div>
                    </div>
                    <form action={updateProjectStatus} className="mt-3 flex gap-1.5">
                      <input type="hidden" name="id" value={p.id} />
                      <select name="status" defaultValue={p.status} className="select h-7 flex-1 py-0 text-[10.5px]">
                        {["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"].map((s) => (
                          <option key={s} value={s}>
                            {s.replaceAll("_", " ").toLowerCase()}
                          </option>
                        ))}
                      </select>
                      <button className="btn btn-sm h-7" type="submit">
                        Update
                      </button>
                    </form>
                  </Panel>
                );
              })}
            </div>
          )}

          {projects.length > 0 && (
            <Panel>
              <PanelHead title="All jobs by project" />
              <Table head={["Project", "Jobs", "Value", "Status"]}>
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium">{p.name}</td>
                    <td className="text-[var(--muted)]">
                      {p.jobs.length} ·{" "}
                      <Link href={`/app/jobs`} className="text-[10.5px] text-[var(--accent)] hover:underline">
                        view
                      </Link>
                    </td>
                    <td className="numeric">{money(p.jobs.reduce((s, j) => s + j.contractValueCents, 0), p.currency, { compact: true })}</td>
                    <td>
                      <Badge value={p.status} />
                    </td>
                  </tr>
                ))}
              </Table>
            </Panel>
          )}
        </div>

        <Panel className="scroll-mt-20">
          <div id="new" />
          <PanelHead title="New project" icon="layers" />
          {params.error === "name" && (
            <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2 text-[11.5px] text-[var(--danger)]">
              A project name is required.
            </p>
          )}
          <form action={createProject} className="space-y-2.5">
            <Field label="Project name">
              <input name="name" required className="input" placeholder="Avondale kitchen renovation" />
            </Field>
            <Field label="Customer">
              <select name="customerId" className="select" defaultValue="">
                <option value="">Internal project</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Start">
                <input name="startDate" type="date" className="input" />
              </Field>
              <Field label="End">
                <input name="endDate" type="date" className="input" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Budget">
                <input name="budget" className="input" inputMode="decimal" placeholder="8000.00" />
              </Field>
              <SelectField name="currency" label="Currency" defaultValue={tenant.business.baseCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
            </div>
            <SelectField
              name="status"
              label="Status"
              options={[
                { value: "PLANNING", label: "Planning" },
                { value: "ACTIVE", label: "Active" },
                { value: "ON_HOLD", label: "On hold" },
              ]}
            />
            <Field label="Description">
              <textarea name="description" className="textarea" rows={3} placeholder="Scope, milestones, client expectations…" />
            </Field>
            <button className="btn btn-primary w-full" type="submit">
              Create project
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
