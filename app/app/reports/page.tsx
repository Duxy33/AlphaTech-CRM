import Link from "next/link";
import { AreaChart, Donut } from "@/components/charts";
import { Badge, Empty, PageHeader, Panel, PanelHead, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { effectiveInvoiceStatus, getRateMap, jobProfitability, outstandingCents, toBase } from "@/lib/finance";
import { fmtDate, lastMonths } from "@/lib/format";
import { money, percent } from "@/lib/money";
import { LEAD_STAGES } from "@/lib/catalog";

export const metadata = { title: "Reports" };

const COLORS = ["#E0B15F", "#7FB2F0", "#7FC99A", "#B99CE8", "#E09A8A", "#79C7C0", "#D9A6C7", "#B7B9C9"];

export default async function ReportsPage() {
  const tenant = await guard("reports.view");
  const base = tenant.business.baseCurrency;
  const rates = await getRateMap(tenant.business.id, base);
  const months = lastMonths(12);
  const now = new Date();

  const [payments, invoices, leads, expenses, customers, profit, ratesList] = await Promise.all([
    prisma.payment.findMany({ where: { businessId: tenant.business.id }, orderBy: { receivedAt: "desc" } }),
    prisma.invoice.findMany({ where: { businessId: tenant.business.id }, include: { customer: true } }),
    prisma.lead.findMany({ where: { businessId: tenant.business.id } }),
    prisma.expense.findMany({ where: { businessId: tenant.business.id } }),
    prisma.customer.findMany({ where: { businessId: tenant.business.id, isArchived: false } }),
    jobProfitability(tenant.business.id, 15),
    prisma.exchangeRate.findMany({
      where: { businessId: tenant.business.id },
      orderBy: { effectiveDate: "desc" },
    }),
  ]);

  const series = months.map((m) => ({
    label: m.label,
    value: payments
      .filter((p) => {
        const d = new Date(p.receivedAt);
        return d.getFullYear() === m.start.getFullYear() && d.getMonth() === m.start.getMonth();
      })
      .reduce((s, p) => s + (toBase(p.amountCents, p.currency, rates) ?? 0), 0),
  }));
  const collected12 = series.reduce((s, x) => s + x.value, 0);

  // ---- per-currency position
  const currencyRows = new Map<string, { invoiced: number; paid: number; due: number; count: number }>();
  for (const inv of invoices) {
    if (inv.status === "VOID") continue;
    const row = currencyRows.get(inv.currency) ?? { invoiced: 0, paid: 0, due: 0, count: 0 };
    row.invoiced += inv.totalCents;
    row.paid += inv.amountPaidCents;
    row.due += outstandingCents(inv);
    row.count += 1;
    currencyRows.set(inv.currency, row);
  }

  // ---- aging (base equivalent)
  const buckets = [
    { label: "Not yet due", min: -9999, max: 0 },
    { label: "1–30 days", min: 1, max: 30 },
    { label: "31–60 days", min: 31, max: 60 },
    { label: "60+ days", min: 61, max: 99999 },
  ].map((b) => ({ ...b, value: 0, count: 0 }));

  for (const inv of invoices) {
    const status = effectiveInvoiceStatus(inv);
    if (!["SENT", "PARTIALLY_PAID", "OVERDUE"].includes(status)) continue;
    const days = inv.dueDate ? Math.floor((now.getTime() - inv.dueDate.getTime()) / 86_400_000) : 0;
    const bucket = buckets.find((b) => days >= b.min && days <= b.max) ?? buckets[buckets.length - 1];
    bucket.value += toBase(outstandingCents(inv), inv.currency, rates) ?? 0;
    bucket.count += 1;
  }

  // ---- lead conversion by source
  const bySource = new Map<string, { total: number; won: number; value: number }>();
  for (const l of leads) {
    const row = bySource.get(l.source) ?? { total: 0, won: 0, value: 0 };
    row.total += 1;
    if (l.stage === "WON") {
      row.won += 1;
      row.value += toBase(l.valueCents, l.currency, rates) ?? 0;
    }
    bySource.set(l.source, row);
  }

  // ---- top customers
  const topCustomers = customers
    .map((c) => {
      const paid = payments
        .filter((p) => p.customerId === c.id)
        .reduce((s, p) => s + (toBase(p.amountCents, p.currency, rates) ?? 0), 0);
      return { name: c.name, id: c.id, paid };
    })
    .filter((c) => c.paid > 0)
    .sort((a, b) => b.paid - a.paid)
    .slice(0, 6);

  // ---- expenses by category
  const byCategory = new Map<string, number>();
  for (const e of expenses) {
    const value = toBase(e.amountCents, e.currency, rates);
    if (value === null) continue;
    byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + value);
  }
  const expenseDonut = [...byCategory.entries()].map(([label, value], i) => ({
    label: label.toLowerCase(),
    value,
    color: COLORS[i % COLORS.length],
  }));

  const stageCounts = LEAD_STAGES.map((s) => ({
    ...s,
    count: leads.filter((l) => l.stage === s.value).length,
  }));

  const won = leads.filter((l) => l.stage === "WON").length;
  const closed = leads.filter((l) => ["WON", "LOST"].includes(l.stage)).length;
  const hasOutstanding = [...currencyRows.values()].some((r) => r.due > 0);

  return (
    <div>
      <PageHeader
        eyebrow="Analytics"
        title="Reports"
        subtitle={`Revenue, receivables, conversion and margin. Combined figures convert to ${base} using recorded rates only.`}
        actions={
          <Link href="/app/ai-assistant" className="btn btn-sm">
            <Icon name="sparkles" size={13} /> Written summary
          </Link>
        }
      />

      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel className="py-3.5">
          <p className="eyebrow">Collected · 12 months</p>
          <p className="numeric mt-1.5 text-[20px] font-medium" style={{ color: "var(--ok)" }}>{money(collected12, base, { compact: true })}</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Receivables</p>
          <p className="numeric mt-1.5 text-[20px] font-medium" style={{ color: "var(--warn)" }}>
            {money(
              [...currencyRows.values()].reduce((s, r) => s + (toBase(r.due, base, rates) ?? 0), 0),
              base,
              { compact: true }
            )}
          </p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Win rate</p>
          <p className="numeric mt-1.5 text-[20px] font-medium">{percent(won, Math.max(1, closed))}%</p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">{won} of {closed} closed</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Currencies in use</p>
          <p className="numeric mt-1.5 text-[20px] font-medium">{currencyRows.size}</p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">{ratesList.length} rates recorded</p>
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-3">
          <Panel>
            <PanelHead title="Collections" subtitle="Payments received per month, converted to base" />
            <AreaChart data={series} currency={base} target={tenant.business.targetCents || undefined} height={200} />
          </Panel>

          <Panel>
            <PanelHead title="Currency position" subtitle="Never blended: each currency shown on its own books" />
            {currencyRows.size === 0 ? (
              <Empty icon="wallet" title="No invoices yet" hint="Issue an invoice to build a currency position." />
            ) : (
              <Table head={["Currency", "Invoices", "Invoiced", "Collected", "Outstanding", "Rate to base"]}>
                {[...currencyRows.entries()].map(([currency, row]) => (
                  <tr key={currency}>
                    <td className="font-medium">{currency}</td>
                    <td className="numeric text-[var(--muted)]">{row.count}</td>
                    <td className="numeric">{money(row.invoiced, currency, { compact: true })}</td>
                    <td className="numeric" style={{ color: "var(--ok)" }}>{money(row.paid, currency, { compact: true })}</td>
                    <td className="numeric" style={{ color: row.due ? "var(--warn)" : "var(--muted)" }}>
                      {money(row.due, currency, { compact: true })}
                    </td>
                    <td className="numeric text-[11px] text-[var(--faint)]">
                      {currency === base ? "base" : rates[currency] ? rates[currency].toFixed(4) : "not recorded"}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Receivables aging" subtitle="Base-currency equivalent of unpaid balances" />
            <div className="grid gap-2 sm:grid-cols-4">
              {buckets.map((b, i) => (
                <div key={b.label} className="glass-soft p-3">
                  <p className="text-[10px] uppercase tracking-[0.08em] text-[var(--faint)]">{b.label}</p>
                  <p className="numeric mt-1 text-[15px] font-medium" style={{ color: i > 0 ? "var(--warn)" : "var(--text)" }}>
                    {money(b.value, base, { compact: true })}
                  </p>
                  <p className="mt-0.5 text-[9.5px] text-[var(--faint)]">{b.count} invoices</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Conversion by source" subtitle="Which channels actually close" />
            {bySource.size === 0 ? (
              <Empty icon="funnel" title="No leads yet" hint="Lead source conversion appears once deals close." />
            ) : (
              <Table head={["Source", "Leads", "Won", "Win rate", "Won value"]}>
                {[...bySource.entries()].map(([source, row]) => (
                  <tr key={source}>
                    <td className="font-medium capitalize">{source.toLowerCase().replaceAll("_", " ")}</td>
                    <td className="numeric text-[var(--muted)]">{row.total}</td>
                    <td className="numeric text-[var(--muted)]">{row.won}</td>
                    <td>
                      <span className="chip text-[10px]">{percent(row.won, row.total)}%</span>
                    </td>
                    <td className="numeric">{money(row.value, base, { compact: true })}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Job margin" subtitle="Collected revenue minus recorded costs" />
            {profit.length === 0 ? (
              <Empty icon="pie" title="No jobs yet" />
            ) : (
              <Table head={["Job", "Collected", "Costs", "Margin", "%"]}>
                {profit.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/app/jobs/${p.id}`} className="font-medium hover:text-[var(--accent)]">{p.title}</Link>
                    </td>
                    <td className="numeric text-[var(--muted)]">{money(p.paidCents, p.currency, { compact: true })}</td>
                    <td className="numeric text-[var(--muted)]">{money(p.expenseCents, p.currency, { compact: true })}</td>
                    <td className="numeric" style={{ color: p.marginCents >= 0 ? "var(--ok)" : "var(--danger)" }}>
                      {money(p.marginCents, p.currency, { compact: true })}
                    </td>
                    <td className="numeric text-[11px]">{p.marginPct === null ? "—" : `${p.marginPct}%`}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Cost mix" subtitle="Expenses by category (base)" />
            {expenseDonut.length === 0 ? (
              <Empty icon="chart" title="No expenses recorded" />
            ) : (
              <Donut
                segments={expenseDonut}
                centerLabel="recorded"
                centerValue={money(expenseDonut.reduce((s, x) => s + x.value, 0), base, { compact: true })}
              />
            )}
          </Panel>

          <Panel>
            <PanelHead title="Pipeline composition" subtitle="Lead counts by stage" />
            <ul className="space-y-1.5">
              {stageCounts.map((s) => (
                <li key={s.value} className="flex items-center gap-2 text-[11px]">
                  <span className="w-[74px] text-[var(--muted)]">{s.label}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--border)]">
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${percent(s.count, Math.max(1, leads.length))}%`, background: "var(--accent)", opacity: 0.8 }}
                    />
                  </span>
                  <span className="numeric w-5 text-right text-[10px] text-[var(--faint)]">{s.count}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel>
            <PanelHead title="Top customers" subtitle="By collected value" />
            {topCustomers.length === 0 ? (
              <Empty icon="users" title="No payments yet" />
            ) : (
              <ul className="space-y-2">
                {topCustomers.map((c, i) => (
                  <li key={c.id} className="flex items-center gap-2 text-[11.5px]">
                    <span className="numeric w-3 text-[10px] text-[var(--faint)]">{i + 1}</span>
                    <Link href={`/app/customers/${c.id}`} className="flex-1 truncate hover:text-[var(--accent)]">{c.name}</Link>
                    <span className="numeric text-[var(--muted)]">{money(c.paid, base, { compact: true })}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Exchange rates" subtitle="Stored rates used for conversions" action={<Link href="/app/settings#rates" className="btn btn-ghost btn-sm">Add</Link>} />
            {ratesList.length === 0 ? (
              <p className="text-[11px] text-[var(--faint)]">
                No rates recorded. Multi-currency totals will exclude currencies other than {base}.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {ratesList.slice(0, 8).map((r) => (
                  <li key={r.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--muted)]">
                      {r.fromCurrency} → {r.toCurrency}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="numeric">{r.rate.toFixed(4)}</span>
                      <span className="text-[9px] text-[var(--faint)]">{fmtDate(r.effectiveDate)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Audit readiness" icon="shield" />
            <ul className="space-y-1.5 text-[11px] text-[var(--muted)]">
              <li className="flex gap-2"><Icon name="check" size={12} className="mt-0.5 text-[var(--ok)]" /> Payments store recorder and timestamp</li>
              <li className="flex gap-2"><Icon name="check" size={12} className="mt-0.5 text-[var(--ok)]" /> Invoice totals recomputed server-side</li>
              <li className="flex gap-2"><Icon name="check" size={12} className="mt-0.5 text-[var(--ok)]" /> Currency conversion rate persisted per payment</li>
              <li className="flex gap-2"><Icon name="alert" size={12} className="mt-0.5 text-[var(--warn)]" /> {hasOutstanding ? "Unpaid balances require follow-up" : "No outstanding balances"}</li>
            </ul>
            <Link href="/app/settings#audit" className="btn btn-sm mt-3 w-full">View audit log</Link>
          </Panel>
        </div>
      </div>
    </div>
  );
}
