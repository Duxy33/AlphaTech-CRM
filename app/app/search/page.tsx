import Link from "next/link";
import { Empty, Panel, PanelHead } from "@/components/ui";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { money } from "@/lib/money";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const tenant = await guard("crm.view");
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const businessId = tenant.business.id;

  if (!query) {
    return (
      <div className="mx-auto max-w-3xl">
        <Panel>
          <PanelHead title="Search your workspace" subtitle="Customers, leads, jobs, quotations and invoices" />
          <form action="/app/search" className="flex gap-2">
            <input name="q" className="input" placeholder="Invoice number, customer, job…" autoFocus />
            <button className="btn btn-primary" type="submit">
              Search
            </button>
          </form>
        </Panel>
      </div>
    );
  }

  const contains = { contains: query };
  const [customers, leads, jobs, quotations, invoices] = await Promise.all([
    prisma.customer.findMany({
      where: { businessId, OR: [{ name: contains }, { company: contains }, { email: contains }, { phone: contains }] },
      take: 8,
    }),
    prisma.lead.findMany({
      where: { businessId, OR: [{ name: contains }, { company: contains }, { email: contains }, { description: contains }] },
      take: 8,
    }),
    prisma.job.findMany({
      where: { businessId, OR: [{ title: contains }, { description: contains }, { address: contains }] },
      take: 8,
    }),
    prisma.quotation.findMany({ where: { businessId, number: contains }, include: { customer: true }, take: 8 }),
    prisma.invoice.findMany({ where: { businessId, number: contains }, include: { customer: true }, take: 8 }),
  ]);

  const total = customers.length + leads.length + jobs.length + quotations.length + invoices.length;

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow mb-1">Search</p>
        <h1 className="display text-[26px]">
          {total} result{total === 1 ? "" : "s"} for “{query}”
        </h1>
        <form action="/app/search" className="mt-3 flex max-w-lg gap-2">
          <input name="q" defaultValue={query} className="input" />
          <button className="btn" type="submit">
            Search
          </button>
        </form>
      </div>

      {total === 0 && (
        <Panel>
          <Empty
            icon="search"
            title="Nothing matched"
            hint="Search looks at customer names, leads, job titles and document numbers. Try a shorter term."
          />
        </Panel>
      )}

      {customers.length > 0 && (
        <Panel>
          <PanelHead title="Customers" />
          <ul className="divide-y divide-[var(--border)]">
            {customers.map((c) => (
              <li key={c.id}>
                <Link href={`/app/customers/${c.id}`} className="flex items-center justify-between py-2.5 text-[12.5px] hover:text-[var(--accent)]">
                  <span>
                    {c.name}
                    {c.company && <span className="ml-1.5 text-[11px] text-[var(--faint)]">{c.company}</span>}
                  </span>
                  <span className="text-[10.5px] text-[var(--faint)]">{c.phone ?? c.email ?? ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {leads.length > 0 && (
        <Panel>
          <PanelHead title="Leads" />
          <ul className="divide-y divide-[var(--border)]">
            {leads.map((l) => (
              <li key={l.id}>
                <Link href={`/app/leads/${l.id}`} className="flex items-center justify-between py-2.5 text-[12.5px] hover:text-[var(--accent)]">
                  <span>{l.name}</span>
                  <span className="text-[10.5px] text-[var(--faint)]">
                    {l.stage} · {money(l.valueCents, l.currency)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {jobs.length > 0 && (
        <Panel>
          <PanelHead title="Jobs" />
          <ul className="divide-y divide-[var(--border)]">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link href={`/app/jobs/${j.id}`} className="flex items-center justify-between py-2.5 text-[12.5px] hover:text-[var(--accent)]">
                  <span>{j.title}</span>
                  <span className="text-[10.5px] text-[var(--faint)]">
                    {j.status} · {fmtDate(j.scheduledStart)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {(quotations.length > 0 || invoices.length > 0) && (
        <Panel>
          <PanelHead title="Documents" />
          <ul className="divide-y divide-[var(--border)]">
            {quotations.map((qt) => (
              <li key={qt.id}>
                <Link href={`/app/quotations/${qt.id}`} className="flex items-center justify-between py-2.5 text-[12.5px] hover:text-[var(--accent)]">
                  <span>
                    <span className="numeric">{qt.number}</span>
                    <span className="ml-2 text-[11px] text-[var(--faint)]">{qt.customer?.name ?? "—"}</span>
                  </span>
                  <span className="numeric text-[10.5px] text-[var(--faint)]">Quote · {money(qt.totalCents, qt.currency)}</span>
                </Link>
              </li>
            ))}
            {invoices.map((inv) => (
              <li key={inv.id}>
                <Link href={`/app/invoices/${inv.id}`} className="flex items-center justify-between py-2.5 text-[12.5px] hover:text-[var(--accent)]">
                  <span>
                    <span className="numeric">{inv.number}</span>
                    <span className="ml-2 text-[11px] text-[var(--faint)]">{inv.customer?.name ?? "—"}</span>
                  </span>
                  <span className="numeric text-[10.5px] text-[var(--faint)]">Invoice · {money(inv.totalCents, inv.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
