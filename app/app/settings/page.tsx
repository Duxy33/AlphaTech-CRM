import Link from "next/link";
import { Badge, Callout, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { inviteMember, removeMember, toggleIntegration, updateBusiness, updateMemberRole } from "@/app/actions/settings";
import { createBusinessAction } from "@/app/actions/auth";
import { setExchangeRate } from "@/app/actions/finance";
import { aiConfigured } from "@/lib/ai";
import { CURRENCIES, money } from "@/lib/money";
import { ROLES, roleLabel } from "@/lib/rbac";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { industryName } from "@/lib/catalog";
import { PLAN } from "@/lib/plans";

export const metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; invite?: string; added?: string }>;
}) {
  const tenant = await guard("settings.manage");
  const params = await searchParams;

  const [full, memberships, invitations, rates, subscription, integrations, audit] = await Promise.all([
    prisma.business.findUniqueOrThrow({ where: { id: tenant.business.id } }),
    prisma.membership.findMany({
      where: { businessId: tenant.business.id, isActive: true },
      include: { user: { select: { id: true, name: true, email: true, lastLoginAt: true, platformRole: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.invitation.findMany({
      where: { businessId: tenant.business.id, acceptedAt: null },
      orderBy: { createdAt: "desc" },
    }),
    prisma.exchangeRate.findMany({ where: { businessId: tenant.business.id }, orderBy: { effectiveDate: "desc" }, take: 12 }),
    prisma.subscription.findUnique({ where: { businessId: tenant.business.id } }),
    prisma.integrationConfig.findMany({ where: { businessId: tenant.business.id } }),
    prisma.auditLog.findMany({ where: { businessId: tenant.business.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);

  const plan = subscription ? PLAN[subscription.plan as keyof typeof PLAN] ?? PLAN.GROWTH : PLAN.GROWTH;
  const appUrl = process.env.APP_URL || "http://127.0.0.1:3000";

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        subtitle="Business profile, money defaults, team access and integrations — all scoped to this workspace."
        actions={
          <Link href="/admin/dashboard" className="btn btn-sm">
            <Icon name="shield" size={13} /> Platform admin
          </Link>
        }
      />

      {params.invite && (
        <div className="mb-3">
          <Callout tone="ok" title="Invitation created">
            Share this single-use link with the invited person. It expires in 7 days:
            <code className="mt-1 block break-all rounded bg-[var(--panel-solid)] p-2 text-[11px] text-[var(--text)]">
              {appUrl}/invite/{params.invite}
            </code>
          </Callout>
        </div>
      )}
      {params.added && (
        <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--ok)_35%,transparent)] bg-[color-mix(in_srgb,var(--ok)_8%,transparent)] p-2.5 text-[11.5px] text-[var(--ok)]">
          Existing account added to this workspace.
        </p>
      )}
      {params.error && (
        <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] p-2.5 text-[11.5px] text-[var(--danger)]">
          {params.error === "owner"
            ? "The owner membership cannot be changed or removed here."
            : params.error === "email"
              ? "Enter a valid email address."
              : params.error === "rate"
                ? "Choose a different currency and a positive rate."
                : params.error === "seats"
                  ? "Your plan has no free seats. Remove a member or upgrade the plan first."
                  : "Check the values you submitted."}
        </p>
      )}

      <div className="grid gap-3 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-3">
          <Panel>
            <PanelHead title="Business profile" subtitle={`${industryName(full.industry)} · ${full.slug}`} icon="building" />
            <form action={updateBusiness} className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Business name">
                <input name="name" defaultValue={full.name} required className="input" />
              </Field>
              <Field label="Contact email">
                <input name="email" type="email" defaultValue={full.email ?? ""} className="input" />
              </Field>
              <Field label="Phone">
                <input name="phone" defaultValue={full.phone ?? ""} className="input" />
              </Field>
              <Field label="Address">
                <input name="address" defaultValue={full.address ?? ""} className="input" />
              </Field>
              <SelectField name="baseCurrency" label="Base currency" defaultValue={full.baseCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} — ${c.label}` }))} />
              <Field label="VAT / tax rate %">
                <input name="taxRate" defaultValue={String(full.taxRate)} className="input" inputMode="decimal" />
              </Field>
              <Field label={`Monthly target (${full.baseCurrency})`}>
                <input name="target" defaultValue={(full.targetCents / 100).toFixed(2)} className="input" inputMode="decimal" />
              </Field>
              <Field label="Timezone">
                <select name="timezone" defaultValue={full.timezone} className="select">
                  {["Africa/Harare", "Africa/Johannesburg", "Africa/Gaborone", "Africa/Lusaka", "Africa/Maputo", "Europe/London", "UTC"].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Quotation prefix">
                <input name="quotePrefix" defaultValue={full.quotePrefix} className="input" maxLength={12} />
              </Field>
              <Field label="Invoice prefix">
                <input name="invoicePrefix" defaultValue={full.invoicePrefix} className="input" maxLength={12} />
              </Field>
              <div className="sm:col-span-2">
                <button className="btn btn-primary" type="submit">Save business settings</button>
              </div>
            </form>
            <p className="mt-3 text-[10.5px] leading-relaxed text-[var(--faint)]">
              Changing the base currency does not convert existing documents. New documents default to
              the new base; old records keep the currency they were issued in.
            </p>
          </Panel>

          <Panel>
            <PanelHead title="Team access" subtitle={`${memberships.length} active members · ${plan.seats} seats on ${plan.name}`} icon="users" />
            <Table head={["Member", "Role", "Last sign-in", ""]}>
              {memberships.map((m) => (
                <tr key={m.id}>
                  <td>
                    <p className="font-medium">{m.user.name}</p>
                    <p className="text-[10px] text-[var(--faint)]">{m.user.email}</p>
                  </td>
                  <td>
                    {m.role === "OWNER" ? (
                      <span className="chip chip-accent text-[10px]">Owner</span>
                    ) : (
                      <form action={updateMemberRole} className="flex items-center gap-1">
                        <input type="hidden" name="membershipId" value={m.id} />
                        <select name="role" defaultValue={m.role} className="select h-7 w-[118px] py-0 text-[10px]">
                          {ROLES.filter((r) => r.value !== "OWNER").map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                        <button className="btn btn-sm h-7 px-2" type="submit">
                          <Icon name="check" size={10} />
                        </button>
                      </form>
                    )}
                  </td>
                  <td className="text-[10.5px] text-[var(--faint)]">
                    {m.user.lastLoginAt ? fmtDate(m.user.lastLoginAt) : "Never"}
                  </td>
                  <td className="text-right">
                    {m.role !== "OWNER" && (
                      <form action={removeMember}>
                        <input type="hidden" name="membershipId" value={m.id} />
                        <button className="btn btn-ghost btn-sm text-[var(--danger)]" type="submit">
                          Remove
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </Table>

            <form action={inviteMember} className="mt-4 grid gap-2.5 border-t border-[var(--border)] pt-4 sm:grid-cols-[1.4fr_1fr_auto]">
              <Field label="Invite by email">
                <input name="email" type="email" required className="input" placeholder="name@business.co.zw" />
              </Field>
              <SelectField name="role" label="Role" options={ROLES.filter((r) => r.value !== "OWNER").map((r) => ({ value: r.value, label: r.label }))} defaultValue="TECHNICIAN" />
              <div className="flex items-end">
                <button className="btn btn-primary w-full" type="submit">Send invite</button>
              </div>
            </form>

            {invitations.length > 0 && (
              <div className="mt-3">
                <p className="eyebrow mb-1.5">Pending invitations</p>
                <ul className="space-y-1">
                  {invitations.map((i) => (
                    <li key={i.id} className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--muted)]">
                        {i.email} · {roleLabel(i.role)}
                      </span>
                      <span className="text-[9.5px] text-[var(--faint)]">expires {fmtDate(i.expiresAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>

          <Panel id="workspaces">
            <PanelHead title="Workspaces" subtitle="One login can operate several independent businesses" icon="layers" />
            <ul className="space-y-1.5">
              {tenant.memberships.map((m) => (
                <li key={m.businessId} className="flex items-center justify-between rounded-lg border border-[var(--border)] px-2.5 py-2 text-[11.5px]">
                  <span>{m.name}</span>
                  <span className="chip text-[9.5px]">{m.role.toLowerCase()}</span>
                </li>
              ))}
            </ul>
            <form action={createBusinessAction} className="mt-3 grid gap-2.5 border-t border-[var(--border)] pt-3 sm:grid-cols-[1.5fr_1fr_1fr_auto]">
              <Field label="New workspace">
                <input name="businessName" required className="input" placeholder="Second branch" />
              </Field>
              <Field label="Industry">
                <input name="industry" className="input" defaultValue="general-services" />
              </Field>
              <SelectField name="currency" label="Currency" options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
              <div className="flex items-end">
                <button className="btn w-full" type="submit">Create</button>
              </div>
            </form>
            <p className="mt-2 text-[10px] text-[var(--faint)]">
              Each workspace has its own records, money and team. Switching is available in the sidebar.
            </p>
          </Panel>

          <Panel id="audit">
            <PanelHead title="Audit log" subtitle="Sensitive actions in this workspace" icon="shield" />
            {audit.length === 0 ? (
              <p className="text-[11.5px] text-[var(--faint)]">No entries yet.</p>
            ) : (
              <Table head={["When", "Actor", "Action", "Entity"]}>
                {audit.map((a) => (
                  <tr key={a.id}>
                    <td className="text-[10.5px] text-[var(--faint)]">{fmtDateTime(a.createdAt)}</td>
                    <td className="text-[11px]">{a.actorName ?? "System"}</td>
                    <td className="text-[11px] text-[var(--muted)]">{a.action}</td>
                    <td className="text-[10px] text-[var(--faint)]">{a.entityType}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Subscription" icon="receipt" />
            {subscription ? (
              <>
                <div className="flex items-baseline justify-between">
                  <p className="text-[15px] font-medium">{plan.name}</p>
                  <Badge value={subscription.status} />
                </div>
                <p className="mt-1 numeric text-[12px] text-[var(--muted)]">
                  {money(subscription.priceCents || plan.priceCents, subscription.currency)} / month · {subscription.seats} seats
                </p>
                <p className="mt-2 text-[11px] text-[var(--faint)]">
                  {subscription.status === "TRIAL"
                    ? `Trial ends ${fmtDate(subscription.trialEndsAt)}`
                    : `Current period ends ${fmtDate(subscription.currentPeriodEnd)}`}
                </p>
                <p className="mt-3 text-[10.5px] leading-relaxed text-[var(--faint)]">
                  Plan changes are handled by AlphaTech Super Admin so seats and billing stay consistent.
                </p>
              </>
            ) : (
              <p className="text-[11.5px] text-[var(--faint)]">No subscription record.</p>
            )}
          </Panel>

          <Panel>
            <PanelHead title="AI provider" icon="sparkles" />
            <div className="flex items-center justify-between">
              <p className="text-[12px]">OpenAI-compatible</p>
              <span className={`chip ${aiConfigured() ? "chip-ok" : "chip-warn"}`}>{aiConfigured() ? "connected" : "not configured"}</span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--faint)]">
              Configured on the server via <code>OPENAI_API_KEY</code>. Keys are never stored in this
              database or exposed to the browser.
            </p>
            <Link href="/app/ai-assistant" className="btn btn-sm mt-2.5 w-full">Open assistant</Link>
          </Panel>

          <Panel>
            <PanelHead title="Integrations" subtitle="Adapters that are safe to enable now" icon="zap" />
            <ul className="space-y-2">
              {[
                { provider: "payments.ecocash", label: "EcoCash adapter", note: "Requires provider credentials before confirmation is automated." },
                { provider: "payments.bank", label: "Bank transfer reconciliation", note: "Manual recording is available today; statement import is adapter work." },
                { provider: "comms.email", label: "Email delivery", note: "Without a provider, messages are stored in the inbox only." },
              ].map((i) => {
                const record = integrations.find((x) => x.provider === i.provider);
                return (
                  <li key={i.provider} className="rounded-lg border border-[var(--border)] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11.5px] font-medium">{i.label}</p>
                      <form action={toggleIntegration}>
                        <input type="hidden" name="provider" value={i.provider} />
                        <button className="btn btn-sm h-7" type="submit">
                          {record?.enabled ? "Disable" : "Enable"}
                        </button>
                      </form>
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed text-[var(--faint)]">{i.note}</p>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[10px] text-[var(--faint)]">
              Enabling an adapter records intent. No payment is ever auto-confirmed without provider
              credentials and a verified webhook.
            </p>
          </Panel>

          <Panel id="rates">
            <PanelHead title="Exchange rates" subtitle={`Rates into ${full.baseCurrency}`} icon="refresh" />
            {rates.length === 0 ? (
              <p className="text-[11px] text-[var(--faint)]">No rates recorded.</p>
            ) : (
              <ul className="mb-3 space-y-1.5">
                {rates.map((r) => (
                  <li key={r.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--muted)]">{r.fromCurrency} → {r.toCurrency}</span>
                    <span className="flex items-center gap-2">
                      <span className="numeric">{r.rate.toFixed(4)}</span>
                      <span className="text-[9px] text-[var(--faint)]">{fmtDate(r.effectiveDate)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <form action={setExchangeRate} className="space-y-2.5 border-t border-[var(--border)] pt-3">
              <div className="grid grid-cols-2 gap-2.5">
                <SelectField
                  name="fromCurrency"
                  label="From"
                  options={CURRENCIES.filter((c) => c.code !== full.baseCurrency).map((c) => ({ value: c.code, label: c.code }))}
                />
                <Field label={`To (${full.baseCurrency})`}>
                  <input className="input" value={full.baseCurrency} readOnly />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Rate">
                  <input name="rate" className="input" inputMode="decimal" placeholder="0.0385" />
                </Field>
                <Field label="Effective">
                  <input name="effectiveDate" type="date" className="input" />
                </Field>
              </div>
              <button className="btn w-full" type="submit">Record rate</button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
