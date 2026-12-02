import Link from "next/link";
import { Icon } from "@/components/icons";
import { PageHeader, Panel, PanelHead } from "@/components/ui";
import { AiPanel } from "@/components/ai-panel";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { aiConfigured } from "@/lib/ai";
import { getRateMap, toBase } from "@/lib/finance";
import { money } from "@/lib/money";

export const metadata = { title: "AI assistant" };

export default async function AiAssistantPage() {
  const tenant = await guard("ai.use");
  const configured = aiConfigured();
  const rates = await getRateMap(tenant.business.id, tenant.business.baseCurrency);

  const [leads, invoices, jobs] = await Promise.all([
    prisma.lead.findMany({
      where: { businessId: tenant.business.id, stage: { notIn: ["WON", "LOST"] } },
      orderBy: { updatedAt: "desc" },
      take: 25,
      select: { id: true, name: true, stage: true, valueCents: true, currency: true },
    }),
    prisma.invoice.findMany({
      where: { businessId: tenant.business.id, status: { in: ["SENT", "PARTIALLY_PAID", "OVERDUE"] } },
    }),
    prisma.job.findMany({
      where: { businessId: tenant.business.id, status: { in: ["SCHEDULED", "IN_PROGRESS", "ON_HOLD"] } },
    }),
  ]);

  const pipeline = leads.reduce((s, l) => s + (toBase(l.valueCents, l.currency, rates) ?? 0), 0);
  const overdue = invoices.filter((i) => i.dueDate && i.dueDate < new Date());

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title="AI business assistant"
        subtitle="Grounded in this workspace: open pipeline, overdue invoices and active jobs. Drafts only — you approve every action."
        actions={
          <span className={`chip ${configured ? "chip-ok" : "chip-warn"}`}>
            <Icon name={configured ? "check" : "alert"} size={11} />
            {configured ? "Provider connected" : "Provider not configured"}
          </span>
        }
      />

      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <Panel className="py-3.5">
          <p className="eyebrow">Open pipeline in context</p>
          <p className="numeric mt-1.5 text-[20px] font-medium">{money(pipeline, tenant.business.baseCurrency, { compact: true })}</p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">{leads.length} open deals</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Overdue invoices</p>
          <p className="numeric mt-1.5 text-[20px] font-medium" style={{ color: overdue.length ? "var(--danger)" : "var(--ok)" }}>
            {overdue.length}
          </p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">Available to the assistant</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Active jobs</p>
          <p className="numeric mt-1.5 text-[20px] font-medium">{jobs.length}</p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">Status and progress included</p>
        </Panel>
      </div>

      <AiPanel configured={configured} leads={leads.map((l) => ({ id: l.id, name: l.name, stage: l.stage }))} />

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel>
          <PanelHead title="What it can see" icon="shield" />
          <ul className="space-y-1.5 text-[11.5px] text-[var(--muted)]">
            {["Aggregated pipeline by stage", "Overdue invoice amounts and age", "Active jobs and progress", "Recent lead value and source"].map((x) => (
              <li key={x} className="flex gap-2">
                <Icon name="check" size={12} className="mt-0.5 text-[var(--ok)]" />
                {x}
              </li>
            ))}
          </ul>
          <p className="mt-2.5 text-[10px] text-[var(--faint)]">Scoped to {tenant.business.name} only.</p>
        </Panel>
        <Panel>
          <PanelHead title="What it cannot do" icon="alert" />
          <ul className="space-y-1.5 text-[11.5px] text-[var(--muted)]">
            {["Issue or void an invoice", "Record or confirm a payment", "Send email or WhatsApp to a customer", "Change financial records"].map((x) => (
              <li key={x} className="flex gap-2">
                <Icon name="x" size={12} className="mt-0.5 text-[var(--danger)]" />
                {x}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <PanelHead title="Do it yourself" />
          <div className="flex flex-col gap-1.5">
            <Link href="/app/leads" className="btn btn-sm justify-between">
              Review leads <Icon name="arrow" size={12} />
            </Link>
            <Link href="/app/invoices?status=OVERDUE" className="btn btn-sm justify-between">
              Overdue invoices <Icon name="arrow" size={12} />
            </Link>
            <Link href="/app/reports" className="btn btn-sm justify-between">
              Financial reports <Icon name="arrow" size={12} />
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
