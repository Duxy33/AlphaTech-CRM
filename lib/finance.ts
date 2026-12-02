import "server-only";
import { prisma } from "@/lib/db";
import { convertCents } from "@/lib/money";

export type RateMap = Record<string, number>;

/**
 * Latest recorded rate from each currency into the workspace base currency.
 * Currencies without a recorded rate are reported as `null` rather than being
 * silently treated as 1:1 — callers must surface that.
 */
export async function getRateMap(businessId: string, baseCurrency: string): Promise<RateMap> {
  const rates = await prisma.exchangeRate.findMany({
    where: { businessId, toCurrency: baseCurrency },
    orderBy: { effectiveDate: "desc" },
  });
  const map: RateMap = { [baseCurrency]: 1 };
  for (const r of rates) {
    if (map[r.fromCurrency] === undefined) map[r.fromCurrency] = r.rate;
  }
  return map;
}

export function toBase(cents: number, currency: string, rates: RateMap) {
  if (currency in rates) return convertCents(cents, rates[currency]);
  return null;
}

export function outstandingCents(invoice: { totalCents: number; amountPaidCents: number }) {
  return Math.max(0, invoice.totalCents - invoice.amountPaidCents);
}

export function effectiveInvoiceStatus(invoice: {
  status: string;
  dueDate: Date | null;
  totalCents: number;
  amountPaidCents: number;
}): string {
  if (["DRAFT", "VOID"].includes(invoice.status)) return invoice.status;
  if (invoice.amountPaidCents >= invoice.totalCents && invoice.totalCents > 0) return "PAID";
  if (invoice.dueDate && invoice.dueDate.getTime() < Date.now() && invoice.amountPaidCents < invoice.totalCents) {
    return "OVERDUE";
  }
  if (invoice.amountPaidCents > 0) return "PARTIALLY_PAID";
  return invoice.status;
}

export type JobProfit = {
  id: string;
  title: string;
  currency: string;
  contractCents: number;
  invoicedCents: number;
  paidCents: number;
  expenseCents: number;
  marginCents: number;
  marginPct: number | null;
};

export async function jobProfitability(businessId: string, limit = 50): Promise<JobProfit[]> {
  const jobs = await prisma.job.findMany({
    where: { businessId },
    include: {
      invoices: { where: { status: { not: "VOID" } } },
      expenses: true,
    },
    orderBy: [{ status: "asc" }, { scheduledStart: "desc" }],
    take: limit,
  });

  return jobs.map((job) => {
    const invoiced = job.invoices.reduce((s, i) => s + i.totalCents, 0);
    const paid = job.invoices.reduce((s, i) => s + i.amountPaidCents, 0);
    const expense = job.expenses.reduce((s, e) => s + e.amountCents, 0);
    const revenue = paid || invoiced;
    const margin = revenue - expense;
    return {
      id: job.id,
      title: job.title,
      currency: job.currency,
      contractCents: job.contractValueCents,
      invoicedCents: invoiced,
      paidCents: paid,
      expenseCents: expense,
      marginCents: margin,
      marginPct: revenue > 0 ? Math.round((margin / revenue) * 100) : null,
    };
  });
}
