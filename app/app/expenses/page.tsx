import Link from "next/link";
import { Empty, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createExpense } from "@/app/actions/finance";
import { jobProfitability } from "@/lib/finance";
import { fmtDate } from "@/lib/format";
import { CURRENCIES, PAYMENT_METHODS, money, paymentMethodLabel } from "@/lib/money";

export const metadata = { title: "Expenses" };

const CATEGORIES = ["MATERIALS", "LABOUR", "TRANSPORT", "EQUIPMENT", "SUBCONTRACTOR", "OVERHEADS", "OTHER"];

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string; error?: string }>;
}) {
  const tenant = await guard("finance.view");
  const params = await searchParams;

  const [expenses, jobs, profit] = await Promise.all([
    prisma.expense.findMany({
      where: { businessId: tenant.business.id },
      include: { job: true },
      orderBy: { date: "desc" },
      take: 100,
    }),
    prisma.job.findMany({
      where: { businessId: tenant.business.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, currency: true },
    }),
    jobProfitability(tenant.business.id, 25),
  ]);

  const now = new Date();
  const thisMonth = expenses.filter((e) => e.date.getMonth() === now.getMonth() && e.date.getFullYear() === now.getFullYear());
  const byCategory = new Map<string, number>();
  for (const e of expenses) {
    if (e.currency !== tenant.business.baseCurrency) continue;
    byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amountCents);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Expenses & profitability"
        subtitle="Costs recorded against jobs drive the margin figure. Base-currency totals exclude other currencies rather than guessing a rate."
        actions={
          <a href="#new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={13} /> Add expense
          </a>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Panel className="py-3.5">
          <p className="eyebrow">Recorded costs</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{money(expenses.filter((e) => e.currency === tenant.business.baseCurrency).reduce((s, e) => s + e.amountCents, 0), tenant.business.baseCurrency, { compact: true })}</p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">In {tenant.business.baseCurrency}</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">This month</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{money(thisMonth.filter((e) => e.currency === tenant.business.baseCurrency).reduce((s, e) => s + e.amountCents, 0), tenant.business.baseCurrency, { compact: true })}</p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">{thisMonth.length} records</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Largest category</p>
          <p className="mt-1.5 text-[16px] font-medium capitalize">
            {[...byCategory.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]?.toLowerCase() ?? "—"}
          </p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">Across all jobs</p>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-3">
          <Panel padded={false} className="p-4">
            <PanelHead title="Expense ledger" subtitle="Materials, labour, transport and overheads" />
            {expenses.length === 0 ? (
              <Empty icon="chart" title="No expenses" hint="Record material and labour costs to see true job margin." />
            ) : (
              <Table head={["Date", "Description", "Job", "Category", "Method", "Amount"]}>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="text-[11px] text-[var(--muted)]">{fmtDate(e.date)}</td>
                    <td>
                      <p className="font-medium">{e.description}</p>
                      {e.vendor && <p className="text-[10px] text-[var(--faint)]">{e.vendor}</p>}
                    </td>
                    <td className="text-[11px] text-[var(--muted)]">
                      {e.job ? (
                        <Link href={`/app/jobs/${e.job.id}`} className="hover:text-[var(--accent)]">
                          {e.job.title}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <span className="chip text-[10px]">{e.category.toLowerCase()}</span>
                    </td>
                    <td className="text-[10.5px] text-[var(--faint)]">{paymentMethodLabel(e.paymentMethod)}</td>
                    <td className="numeric">{money(e.amountCents, e.currency)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Job profitability" subtitle="Collected revenue minus recorded expenses, per job" />
            {profit.length === 0 ? (
              <Empty icon="pie" title="No job data" hint="Create jobs and record costs to see margins." />
            ) : (
              <Table head={["Job", "Paid", "Costs", "Margin", "Margin %"]}>
                {profit.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/app/jobs/${p.id}`} className="font-medium hover:text-[var(--accent)]">
                        {p.title}
                      </Link>
                    </td>
                    <td className="numeric text-[var(--muted)]">{money(p.paidCents, p.currency, { compact: true })}</td>
                    <td className="numeric text-[var(--muted)]">{money(p.expenseCents, p.currency, { compact: true })}</td>
                    <td className="numeric" style={{ color: p.marginCents >= 0 ? "var(--ok)" : "var(--danger)" }}>
                      {money(p.marginCents, p.currency, { compact: true })}
                    </td>
                    <td>
                      {p.marginPct === null ? (
                        <span className="text-[10.5px] text-[var(--faint)]">no revenue</span>
                      ) : (
                        <span className="chip text-[10px]" style={{ color: p.marginPct < 15 ? "var(--danger)" : "var(--ok)" }}>
                          {p.marginPct}%
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
            <p className="mt-3 text-[10px] text-[var(--faint)]">
              Margin uses collected revenue where payments exist, otherwise invoiced value. Unpaid
              invoices therefore show as margin at risk rather than cash.
            </p>
          </Panel>
        </div>

        <Panel className="scroll-mt-20">
          <div id="new" />
          <PanelHead title="Record an expense" icon="chart" />
          {params.error && (
            <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2 text-[11.5px] text-[var(--danger)]">
              Add a description, an amount above zero, and a valid job if selected.
            </p>
          )}
          <form action={createExpense} className="space-y-2.5">
            <Field label="Description">
              <input name="description" required className="input" placeholder="40 bags cement" />
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Amount">
                <input name="amount" required className="input" inputMode="decimal" placeholder="240.00" />
              </Field>
              <SelectField name="currency" label="Currency" defaultValue={tenant.business.baseCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
            </div>
            <Field label="Job">
              <select name="jobId" className="select" defaultValue={params.job ?? ""}>
                <option value="">Not job-related</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <SelectField name="category" label="Category" options={CATEGORIES.map((c) => ({ value: c, label: c.toLowerCase() }))} />
              <SelectField name="paymentMethod" label="Paid by" options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))} />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Vendor">
                <input name="vendor" className="input" placeholder="Supplier name" />
              </Field>
              <Field label="Date">
                <input name="date" type="date" className="input" />
              </Field>
            </div>
            <button className="btn btn-primary w-full" type="submit">
              Record expense
            </button>
          </form>
          <p className="mt-3 text-[10px] leading-relaxed text-[var(--faint)]">
            Expenses reduce job margin. They never modify invoices or payments — those stay
            independent for audit purposes.
          </p>
        </Panel>
      </div>
    </div>
  );
}
