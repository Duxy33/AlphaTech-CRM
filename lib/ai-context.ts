import "server-only";
import { prisma } from "@/lib/db";
import { getRateMap, toBase } from "@/lib/finance";

export type Snapshot = {
  businessName: string;
  industry: string;
  baseCurrency: string;
  openPipelineByStage: { stage: string; count: number; value: string }[];
  /** Leads whose currency has no recorded rate into the base currency. */
  excludedFromPipelineTotal: number;
  recentLeads: { name: string; stage: string; value: string; source: string }[];
  overdueInvoices: { number: string; customer: string; amount: string; daysOverdue: number }[];
  jobs: { title: string; status: string; progress: number }[];
};

/** Aggregated, tenant-scoped business context for the AI assistant. */
export async function buildSnapshot(businessId: string, baseCurrency: string, businessName: string, industry: string): Promise<Snapshot> {
  const now = new Date();
  const [leads, invoices, jobs] = await Promise.all([
    prisma.lead.findMany({
      where: { businessId, stage: { notIn: ["WON", "LOST"] } },
      orderBy: { updatedAt: "desc" },
      take: 40,
    }),
    prisma.invoice.findMany({
      where: { businessId, status: { in: ["SENT", "PARTIALLY_PAID", "OVERDUE"] } },
      include: { customer: true },
      orderBy: { dueDate: "asc" },
      take: 25,
    }),
    prisma.job.findMany({
      where: { businessId, status: { in: ["SCHEDULED", "IN_PROGRESS", "ON_HOLD"] } },
      orderBy: { scheduledStart: "asc" },
      take: 20,
    }),
  ]);

  // Pipeline value is only ever summed through recorded rates. A currency with
  // no rate is excluded and counted, never treated as 1:1.
  const rates = await getRateMap(businessId, baseCurrency);
  const stageMap = new Map<string, { count: number; value: number }>();
  let excluded = 0;
  for (const l of leads) {
    const cur = stageMap.get(l.stage) ?? { count: 0, value: 0 };
    cur.count += 1;
    const converted = l.currency === baseCurrency ? l.valueCents : toBase(l.valueCents, l.currency, rates);
    if (converted === null) excluded += 1;
    else cur.value += converted;
    stageMap.set(l.stage, cur);
  }

  return {
    businessName,
    industry,
    baseCurrency,
    openPipelineByStage: [...stageMap.entries()].map(([stage, v]) => ({
      stage,
      count: v.count,
      value: `${baseCurrency} ${(v.value / 100).toFixed(2)}`,
    })),
    excludedFromPipelineTotal: excluded,
    recentLeads: leads.slice(0, 10).map((l) => ({
      name: l.name,
      stage: l.stage,
      value: `${l.currency} ${(l.valueCents / 100).toFixed(2)}`,
      source: l.source,
    })),
    overdueInvoices: invoices
      .filter((i) => i.dueDate && i.dueDate < now)
      .map((i) => ({
        number: i.number,
        customer: i.customer?.name ?? "Unassigned",
        amount: `${i.currency} ${((i.totalCents - i.amountPaidCents) / 100).toFixed(2)}`,
        daysOverdue: Math.floor((now.getTime() - (i.dueDate?.getTime() ?? now.getTime())) / 86_400_000),
      })),
    jobs: jobs.map((j) => ({ title: j.title, status: j.status, progress: j.progress })),
  };
}

export function snapshotToText(s: Snapshot) {
  return JSON.stringify(s, null, 2);
}
