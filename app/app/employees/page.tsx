import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createEmployee, createTeam, updateEmployeeStatus } from "@/app/actions/operations";
import { fmtDate } from "@/lib/format";
import { CURRENCIES, money } from "@/lib/money";
import { ROLES, can } from "@/lib/rbac";

export const metadata = { title: "Employees" };

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const tenant = await guard("team.view");
  const params = await searchParams;
  const manage = can(tenant.role, "team.manage");

  const [employees, teams, memberships] = await Promise.all([
    prisma.employee.findMany({
      where: { businessId: tenant.business.id },
      include: { team: true },
      orderBy: [{ status: "asc" }, { name: "asc" }],
    }),
    prisma.team.findMany({ where: { businessId: tenant.business.id }, include: { employees: true } }),
    prisma.membership.findMany({
      where: { businessId: tenant.business.id, isActive: true },
      include: { user: { select: { name: true, email: true, lastLoginAt: true } } },
    }),
  ]);

  const payroll = employees
    .filter((e) => e.status === "ACTIVE" && e.currency === tenant.business.baseCurrency)
    .reduce((s, e) => s + e.hourlyRateCents, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Team"
        title="Employees"
        subtitle="Trade, department, rate and status — plus who can sign in to the workspace and with what role."
        actions={
          manage ? (
            <a href="#new" className="btn btn-primary btn-sm">
              <Icon name="plus" size={13} /> Add employee
            </a>
          ) : undefined
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Panel className="py-3.5">
          <p className="eyebrow">Active employees</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{employees.filter((e) => e.status === "ACTIVE").length}</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Teams</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{teams.length}</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Hourly cost (base)</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{money(payroll, tenant.business.baseCurrency)}</p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">Combined hourly rate</p>
        </Panel>
      </div>

      <div className="mt-3 grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-3">
          <Panel>
            <PanelHead title="Team directory" subtitle="Field staff and office roles" />
            {employees.length === 0 ? (
              <Empty icon="users" title="No employees yet" hint="Add your crew to assign jobs and track labour cost." />
            ) : (
              <Table head={["Employee", "Role", "Team", "Rate", "Status", ""]}>
                {employees.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <p className="font-medium">{e.name}</p>
                      <p className="mt-0.5 text-[10px] text-[var(--faint)]">
                        {e.jobTitle} · {e.email ?? e.phone ?? "no contact"}
                      </p>
                    </td>
                    <td className="text-[11px] text-[var(--muted)]">{e.role.replaceAll("_", " ").toLowerCase()}</td>
                    <td className="text-[11px] text-[var(--muted)]">{e.team?.name ?? "—"}</td>
                    <td className="numeric text-[11.5px]">{money(e.hourlyRateCents, e.currency)}/hr</td>
                    <td>
                      <Badge value={e.status} />
                    </td>
                    <td>
                      {manage && (
                        <form action={updateEmployeeStatus} className="flex gap-1">
                          <input type="hidden" name="id" value={e.id} />
                          <select name="status" defaultValue={e.status} className="select h-7 w-[100px] py-0 text-[10px]">
                            {["ACTIVE", "ON_LEAVE", "INACTIVE"].map((s) => (
                              <option key={s} value={s}>
                                {s.replaceAll("_", " ").toLowerCase()}
                              </option>
                            ))}
                          </select>
                          <button className="btn btn-sm h-7 px-2" type="submit">
                            <Icon name="check" size={11} />
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Workspace access" subtitle="People who can sign in, and their permissions" />
            <Table head={["Member", "Role", "Last sign-in"]}>
              {memberships.map((m) => (
                <tr key={m.id}>
                  <td>
                    <p className="font-medium">{m.user.name}</p>
                    <p className="text-[10px] text-[var(--faint)]">{m.user.email}</p>
                  </td>
                  <td className="text-[11.5px] text-[var(--muted)]">{m.role.replaceAll("_", " ").toLowerCase()}</td>
                  <td className="text-[11px] text-[var(--faint)]">{m.user.lastLoginAt ? fmtDate(m.user.lastLoginAt) : "Never"}</td>
                </tr>
              ))}
            </Table>
            <p className="mt-3 text-[10.5px] text-[var(--faint)]">
              Roles are enforced on the server. Manage members and invitations in Settings.
            </p>
          </Panel>
        </div>

        <div className="space-y-3">
          {manage && (
            <Panel className="scroll-mt-20">
              <div id="new" />
              <PanelHead title="Add employee" icon="users" />
              {params.error && (
                <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2 text-[11.5px] text-[var(--danger)]">
                  Check the required fields and team selection.
                </p>
              )}
              <form action={createEmployee} className="space-y-2.5">
                <Field label="Full name">
                  <input name="name" required className="input" placeholder="Simba Dube" />
                </Field>
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Job title">
                    <input name="jobTitle" required className="input" placeholder="Site foreman" />
                  </Field>
                  <Field label="Department">
                    <input name="department" className="input" placeholder="Groundworks" />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Phone">
                    <input name="phone" className="input" placeholder="+263 …" />
                  </Field>
                  <Field label="Email">
                    <input name="email" type="email" className="input" placeholder="name@…" />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Hourly rate">
                    <input name="hourlyRate" className="input" inputMode="decimal" placeholder="8.50" />
                  </Field>
                  <SelectField name="currency" label="Currency" defaultValue={tenant.business.baseCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <SelectField name="teamId" label="Team" defaultValue="">
                    <option value="">No team</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </SelectField>
                  <Field label="Hired">
                    <input name="hireDate" type="date" className="input" />
                  </Field>
                </div>
                <SelectField
                  name="role"
                  label="Workspace role hint"
                  options={ROLES.filter((r) => r.value !== "OWNER").map((r) => ({ value: r.value, label: r.label }))}
                  defaultValue="TECHNICIAN"
                />
                <button className="btn btn-primary w-full" type="submit">
                  Add employee
                </button>
              </form>
            </Panel>
          )}

          <Panel>
            <PanelHead title="Teams" subtitle="Group crews for scheduling" />
            {teams.length === 0 ? (
              <p className="text-[11.5px] text-[var(--faint)]">No teams yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {teams.map((t) => (
                  <li key={t.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] px-2.5 py-2">
                    <span className="flex items-center gap-2 text-[11.5px]">
                      <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />
                      {t.name}
                    </span>
                    <span className="numeric text-[10px] text-[var(--faint)]">{t.employees.length} people</span>
                  </li>
                ))}
              </ul>
            )}
            {manage && (
              <form action={createTeam} className="mt-3 flex gap-2 border-t border-[var(--border)] pt-3">
                <input name="name" required className="input h-8 flex-1 text-[12px]" placeholder="New team name" />
                <input name="color" type="color" defaultValue="#7FB2F0" className="h-8 w-10 rounded border border-[var(--border)] bg-transparent" />
                <button className="btn btn-sm h-8" type="submit">
                  Add
                </button>
              </form>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Role reference" icon="shield" />
            <ul className="space-y-1.5">
              {ROLES.map((r) => (
                <li key={r.value} className="flex justify-between gap-2 text-[11px]">
                  <span className="text-[var(--muted)]">{r.label}</span>
                  <span className="text-[9.5px] text-[var(--faint)]">{r.hint.split(",")[0]}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
