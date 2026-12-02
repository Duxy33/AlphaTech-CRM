import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createLead, updateLeadStage } from "@/app/actions/crm";
import { LEAD_STAGES, industryPreset, stageMeta } from "@/lib/catalog";
import { fmtDate } from "@/lib/format";
import { CURRENCIES, money } from "@/lib/money";

export const metadata = { title: "Leads" };

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string; q?: string; error?: string }>;
}) {
  const tenant = await guard("crm.view");
  const params = await searchParams;
  const stageFilter = params.stage ?? "OPEN";
  const q = (params.q ?? "").trim();
  const preset = industryPreset(tenant.business.industry);

  const [leads, customers, members] = await Promise.all([
    prisma.lead.findMany({
      where: {
        businessId: tenant.business.id,
        ...(stageFilter === "ALL"
          ? {}
          : stageFilter === "OPEN"
            ? { stage: { notIn: ["WON", "LOST"] } }
            : { stage: stageFilter }),
        ...(q ? { OR: [{ name: { contains: q } }, { company: { contains: q } }] } : {}),
      },
      include: { customer: true },
      orderBy: [{ updatedAt: "desc" }],
      take: 100,
    }),
    prisma.customer.findMany({
      where: { businessId: tenant.business.id, isArchived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.membership.findMany({
      where: { businessId: tenant.business.id, isActive: true },
      include: { user: { select: { id: true, name: true } } },
    }),
  ]);

  const ownerName = (id: string | null) => members.find((m) => m.userId === id)?.user.name ?? "Unassigned";

  return (
    <div>
      <PageHeader
        eyebrow="CRM"
        title="Leads"
        subtitle="Every enquiry with an owner, a value and a next step. Winning a lead creates the customer automatically."
        actions={
          <>
            <Link href="/app/pipeline" className="btn btn-sm">
              <Icon name="funnel" size={13} /> Pipeline
            </Link>
            <a href="#new" className="btn btn-primary btn-sm">
              <Icon name="plus" size={13} /> New lead
            </a>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <Panel padded={false} className="p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <form action="/app/leads" className="flex flex-1 gap-2 sm:max-w-xs">
              <input name="q" defaultValue={q} className="input h-9" placeholder="Search leads…" />
              <button className="btn btn-sm h-9" type="submit">
                <Icon name="search" size={13} />
              </button>
            </form>
            <div className="flex flex-wrap gap-1">
              {[{ value: "OPEN", label: "Open" }, ...LEAD_STAGES].map((s) => (
                <Link
                  key={s.value}
                  href={`/app/leads?stage=${s.value}`}
                  className={`chip text-[10.5px] ${stageFilter === s.value ? "chip-accent" : ""}`}
                >
                  {s.label}
                </Link>
              ))}
            </div>
          </div>

          {leads.length === 0 ? (
            <Empty icon="target" title="No leads in this view" hint="Capture an enquiry or change the stage filter." />
          ) : (
            <Table head={["Lead", "Stage", "Value", "Owner", "Close", ""]}>
              {leads.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link href={`/app/leads/${l.id}`} className="font-medium hover:text-[var(--accent)]">
                      {l.name}
                    </Link>
                    <p className="mt-0.5 text-[10.5px] text-[var(--faint)]">
                      {l.company ?? l.customer?.name ?? "Direct"} · {l.source.toLowerCase().replaceAll("_", " ")}
                    </p>
                  </td>
                  <td>
                    <Badge value={l.stage} />
                  </td>
                  <td className="numeric">
                    {money(l.valueCents, l.currency)}
                    <p className="mt-0.5 text-[10px] text-[var(--faint)]">{l.probability}% weighted</p>
                  </td>
                  <td className="text-[11.5px] text-[var(--muted)]">{ownerName(l.ownerId)}</td>
                  <td className="text-[11px] text-[var(--muted)]">{fmtDate(l.expectedCloseAt)}</td>
                  <td>
                    <form action={updateLeadStage} className="flex items-center gap-1">
                      <input type="hidden" name="id" value={l.id} />
                      <select name="stage" defaultValue={l.stage} className="select h-7 w-[104px] py-0 text-[10.5px]">
                        {LEAD_STAGES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <button className="btn btn-sm h-7 px-2" type="submit" title="Update stage">
                        <Icon name="check" size={11} />
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>

        <div className="space-y-3">
          <Panel className="scroll-mt-20">
            <div id="new" />
            <PanelHead title="Capture a lead" icon="target" subtitle="Added as yours, with stage probability applied" />
            {params.error === "name" && (
              <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2 text-[11.5px] text-[var(--danger)]">
                A lead name is required.
              </p>
            )}
            <form action={createLead} className="space-y-2.5">
              <Field label="Lead name">
                <input name="name" required className="input" placeholder="Tafadzwa Chirwa" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Company">
                  <input name="company" className="input" placeholder="Company" />
                </Field>
                <Field label="Phone">
                  <input name="phone" className="input" placeholder="+263 …" />
                </Field>
              </div>
              <Field label="Email">
                <input name="email" type="email" className="input" placeholder="name@email.com" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <SelectField
                  name="source"
                  label="Source"
                  options={[
                    { value: "WEBSITE", label: "Website" },
                    { value: "REFERRAL", label: "Referral" },
                    { value: "PHONE", label: "Phone" },
                    { value: "WALK_IN", label: "Walk-in" },
                    { value: "SOCIAL", label: "Social" },
                    { value: "OTHER", label: "Other" },
                  ]}
                />
                <SelectField
                  name="stage"
                  label="Stage"
                  defaultValue="NEW"
                  options={LEAD_STAGES.filter((s) => s.value !== "WON" && s.value !== "LOST").map((s) => ({
                    value: s.value,
                    label: s.label,
                  }))}
                />
              </div>
              <Field label="Service category">
                <select name="serviceCategory" className="select" defaultValue={preset.categories[0]}>
                  {preset.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Estimated value">
                  <input name="value" className="input" inputMode="decimal" placeholder="1250.00" />
                </Field>
                <SelectField
                  name="currency"
                  label="Currency"
                  defaultValue={tenant.business.baseCurrency}
                  options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))}
                />
              </div>
              <Field label="Expected close">
                <input name="expectedCloseAt" type="date" className="input" />
              </Field>
              <Field label="Link existing customer">
                <select name="customerId" className="select" defaultValue="">
                  <option value="">No linked customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="What do they need?">
                <textarea name="description" className="textarea" rows={2} placeholder="Scope, site, timing…" />
              </Field>
              <button className="btn btn-primary w-full" type="submit">
                Create lead
              </button>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="Stage guidance" subtitle="Probability applied automatically" />
            <ul className="space-y-1.5">
              {LEAD_STAGES.map((s) => (
                <li key={s.value} className="flex items-center justify-between text-[11.5px]">
                  <span className="text-[var(--muted)]">{s.label}</span>
                  <span className="numeric text-[10.5px] text-[var(--faint)]">{s.probability}%</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
