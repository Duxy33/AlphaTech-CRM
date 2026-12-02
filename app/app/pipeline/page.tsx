import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createLead, updateLeadStage } from "@/app/actions/crm";
import { LEAD_STAGES, industryPreset, stageMeta } from "@/lib/catalog";
import { getRateMap, toBase } from "@/lib/finance";
import { fmtShort } from "@/lib/format";
import { CURRENCIES, money } from "@/lib/money";

export const metadata = { title: "Pipeline" };

const boardStages = LEAD_STAGES.filter((s) => s.value !== "LOST");

export default async function PipelinePage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string }>;
}) {
  const tenant = await guard("crm.view");
  const params = await searchParams;
  const base = tenant.business.baseCurrency;
  const rates = await getRateMap(tenant.business.id, base);
  const preset = industryPreset(tenant.business.industry);

  const leads = await prisma.lead.findMany({
    where: { businessId: tenant.business.id, stage: { not: "LOST" } },
    include: { customer: true },
    orderBy: { valueCents: "desc" },
  });

  const members = await prisma.membership.findMany({
    where: { businessId: tenant.business.id, isActive: true },
    include: { user: { select: { name: true } } },
  });
  const ownerName = (id: string | null) => members.find((m) => m.userId === id)?.user.name;

  const openValue = leads
    .filter((l) => l.stage !== "WON")
    .reduce((s, l) => s + (toBase(l.valueCents, l.currency, rates) ?? 0), 0);
  const weighted = leads
    .filter((l) => l.stage !== "WON")
    .reduce((s, l) => {
      const v = toBase(l.valueCents, l.currency, rates);
      return v === null ? s : s + Math.round((v * l.probability) / 100);
    }, 0);
  const wonValue = leads
    .filter((l) => l.stage === "WON")
    .reduce((s, l) => s + (toBase(l.valueCents, l.currency, rates) ?? 0), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Sales"
        title="Pipeline"
        subtitle="Deal value is stored in the currency it was quoted. Board totals convert to your base currency using recorded rates."
        actions={
          <Link href="/app/leads#new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={13} /> New lead
          </Link>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Panel className="py-3.5">
          <p className="eyebrow">Open pipeline</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{money(openValue, base, { compact: true })}</p>
          <p className="mt-1 text-[10.5px] text-[var(--faint)]">{leads.filter((l) => l.stage !== "WON").length} open deals</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Weighted forecast</p>
          <p className="numeric mt-1.5 text-[22px] font-medium" style={{ color: "var(--accent)" }}>
            {money(weighted, base, { compact: true })}
          </p>
          <p className="mt-1 text-[10.5px] text-[var(--faint)]">Probability applied per stage</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Won value</p>
          <p className="numeric mt-1.5 text-[22px] font-medium" style={{ color: "var(--ok)" }}>
            {money(wonValue, base, { compact: true })}
          </p>
          <p className="mt-1 text-[10.5px] text-[var(--faint)]">{leads.filter((l) => l.stage === "WON").length} won deals</p>
        </Panel>
      </div>

      <div className="scroll-thin -mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
        {boardStages.map((stage) => {
          const stageLeads = leads.filter((l) => l.stage === stage.value);
          const total = stageLeads.reduce((s, l) => s + (toBase(l.valueCents, l.currency, rates) ?? 0), 0);
          const highlight = params.stage === stage.value;
          return (
            <section
              key={stage.value}
              className={`min-w-[276px] flex-1 rounded-[16px] border p-2.5 ${
                highlight ? "border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color-mix(in_srgb,var(--accent)_5%,transparent)]" : "border-[var(--border)] bg-[color-mix(in_srgb,var(--panel)_45%,transparent)]"
              }`}
            >
              <header className="mb-2.5 flex items-baseline justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-medium">{stage.label}</span>
                  <span className="numeric rounded-full bg-[var(--panel-2)] px-1.5 text-[10px] text-[var(--faint)]">
                    {stageLeads.length}
                  </span>
                </div>
                <span className="numeric text-[10.5px] text-[var(--faint)]">
                  {money(total, base, { compact: true })}
                </span>
              </header>

              <div className="space-y-2">
                {stageLeads.length === 0 && (
                  <p className="rounded-[10px] border border-dashed border-[var(--border)] px-2 py-6 text-center text-[10.5px] text-[var(--faint)]">
                    Nothing here
                  </p>
                )}
                {stageLeads.map((lead) => (
                  <article key={lead.id} className="glass glass-hover p-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/app/leads/${lead.id}`} className="text-[12px] font-medium hover:text-[var(--accent)]">
                        {lead.name}
                      </Link>
                      <span className="numeric shrink-0 text-[11px]">{money(lead.valueCents, lead.currency, { compact: true })}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-[var(--faint)]">
                      {lead.company ?? lead.customer?.name ?? "Direct"}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="chip text-[9.5px]">{lead.probability}%</span>
                      {lead.expectedCloseAt && <span className="text-[9.5px] text-[var(--faint)]">{fmtShort(lead.expectedCloseAt)}</span>}
                    </div>
                    {ownerName(lead.ownerId) && (
                      <p className="mt-1.5 truncate text-[9.5px] text-[var(--faint)]">Owner · {ownerName(lead.ownerId)}</p>
                    )}
                    {stage.value !== "WON" ? (
                      <form action={updateLeadStage} className="mt-2 flex gap-1">
                        <input type="hidden" name="id" value={lead.id} />
                        <select name="stage" defaultValue={lead.stage} className="select h-7 flex-1 py-0 text-[10px]">
                          {LEAD_STAGES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        <button className="btn btn-sm h-7 px-2" type="submit" title="Move stage">
                          <Icon name="arrow" size={11} />
                        </button>
                      </form>
                    ) : (
                      <div className="mt-2 flex items-center gap-1.5">
                        <Badge value="WON" />
                        <Link href={`/app/quotations?lead=${lead.id}#new`} className="btn btn-ghost btn-sm h-7 text-[10px]">
                          Quote
                        </Link>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Panel>
          <PanelHead title="Add a deal to the board" subtitle="New enquiries enter at the stage you choose" icon="target" />
          <form action={createLead} className="grid gap-2.5 sm:grid-cols-2">
            <Field label="Lead name">
              <input name="name" required className="input" placeholder="Farai Mutasa" />
            </Field>
            <Field label="Company">
              <input name="company" className="input" placeholder="Nyanga Lodge" />
            </Field>
            <Field label="Phone">
              <input name="phone" className="input" placeholder="+263 …" />
            </Field>
            <Field label="Email">
              <input name="email" type="email" className="input" placeholder="name@email.com" />
            </Field>
            <Field label="Value">
              <input name="value" className="input" inputMode="decimal" placeholder="2500.00" />
            </Field>
            <SelectField name="currency" label="Currency" defaultValue={base} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
            <SelectField
              name="stage"
              label="Stage"
              defaultValue="NEW"
              options={boardStages.map((s) => ({ value: s.value, label: s.label }))}
            />
            <SelectField
              name="serviceCategory"
              label="Service"
              options={preset.categories.map((c) => ({ value: c, label: c }))}
            />
            <Field label="Expected close">
              <input name="expectedCloseAt" type="date" className="input" />
            </Field>
            <Field label="Source">
              <select name="source" className="select" defaultValue="REFERRAL">
                <option value="WEBSITE">Website</option>
                <option value="REFERRAL">Referral</option>
                <option value="PHONE">Phone</option>
                <option value="WALK_IN">Walk-in</option>
                <option value="SOCIAL">Social</option>
                <option value="OTHER">Other</option>
              </select>
            </Field>
            <div className="sm:col-span-2">
              <button className="btn btn-primary w-full" type="submit">
                Add to pipeline
              </button>
            </div>
          </form>
        </Panel>

        <Panel>
          <PanelHead title="How the forecast is calculated" icon="chart" />
          <ul className="space-y-2 text-[11.5px]">
            {LEAD_STAGES.filter((s) => s.value !== "LOST").map((s) => (
              <li key={s.value} className="flex items-center justify-between border-b border-[var(--border)] pb-1.5 last:border-0">
                <span className="text-[var(--muted)]">{s.label}</span>
                <span className="flex items-center gap-2">
                  <span className="h-1 w-12 overflow-hidden rounded-full bg-[var(--border)]">
                    <span className="block h-full rounded-full" style={{ width: `${s.probability}%`, background: "var(--accent)" }} />
                  </span>
                  <span className="numeric text-[10.5px] text-[var(--faint)]">{s.probability}%</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[10.5px] leading-relaxed text-[var(--faint)]">
            Weighted forecast = deal value × stage probability, converted to {base} at the latest
            recorded exchange rate. Deals without a recorded rate are excluded from the total.
          </p>
        </Panel>
      </div>

      {leads.length === 0 && (
        <div className="mt-4">
          <Empty icon="funnel" title="Your pipeline is empty" hint="Add the first deal above, or capture a lead with full detail." />
        </div>
      )}
    </div>
  );
}
