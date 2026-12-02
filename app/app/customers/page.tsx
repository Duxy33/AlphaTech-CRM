import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createCustomer } from "@/app/actions/crm";
import { money } from "@/lib/money";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Customers" };

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; archived?: string; error?: string }>;
}) {
  const tenant = await guard("crm.view");
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const showArchived = params.archived === "1";

  const customers = await prisma.customer.findMany({
    where: {
      businessId: tenant.business.id,
      isArchived: showArchived,
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { company: { contains: q } },
              { email: { contains: q } },
              { phone: { contains: q } },
            ],
          }
        : {}),
    },
    include: {
      invoices: { where: { status: { notIn: ["VOID", "DRAFT"] } } },
      _count: { select: { jobs: true, leads: true } },
    },
    orderBy: { name: "asc" },
    take: 100,
  });

  const balances = new Map<string, Map<string, number>>();
  for (const c of customers) {
    const map = new Map<string, number>();
    for (const inv of c.invoices) {
      const due = Math.max(0, inv.totalCents - inv.amountPaidCents);
      if (due > 0) map.set(inv.currency, (map.get(inv.currency) ?? 0) + due);
    }
    balances.set(c.id, map);
  }

  return (
    <div>
      <PageHeader
        eyebrow="CRM"
        title="Customers"
        subtitle="One profile per customer, with their jobs, quotations, invoices and outstanding balance."
        actions={
          <a href="#new" className="btn btn-primary">
            <Icon name="plus" size={14} /> New customer
          </a>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <div className="space-y-3">
          <Panel padded={false} className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <form action="/app/customers" className="flex max-w-sm flex-1 gap-2">
                <input name="q" defaultValue={q} className="input h-9" placeholder="Search customers…" />
                <button className="btn btn-sm h-9" type="submit">
                  <Icon name="search" size={13} />
                </button>
              </form>
              <div className="flex gap-1.5">
                <Link href="/app/customers" className={`chip ${!showArchived ? "chip-accent" : ""}`}>
                  Active
                </Link>
                <Link href="/app/customers?archived=1" className={`chip ${showArchived ? "chip-accent" : ""}`}>
                  Archived
                </Link>
              </div>
            </div>

            {customers.length === 0 ? (
              <Empty
                icon="users"
                title={q ? "No customers matched" : showArchived ? "No archived customers" : "No customers yet"}
                hint={q ? "Try a different search term." : "Add your first customer with the form on the right."}
              />
            ) : (
              <Table head={["Customer", "Contact", "Records", "Balance", ""]}>
                {customers.map((c) => {
                  const balance = balances.get(c.id)!;
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/app/customers/${c.id}`} className="font-medium hover:text-[var(--accent)]">
                          {c.name}
                        </Link>
                        <p className="mt-0.5 text-[10.5px] text-[var(--faint)]">
                          {c.company ?? "Individual"} · added {fmtDate(c.createdAt)}
                        </p>
                      </td>
                      <td className="text-[11.5px] text-[var(--muted)]">
                        {c.phone && <p>{c.phone}</p>}
                        {c.email && <p className="text-[10.5px] text-[var(--faint)]">{c.email}</p>}
                        {!c.phone && !c.email && "—"}
                      </td>
                      <td className="text-[11px] text-[var(--faint)]">
                        {c._count.jobs} jobs · {c._count.leads} leads
                      </td>
                      <td>
                        {balance.size === 0 ? (
                          <span className="chip chip-ok text-[10px]">Clear</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {[...balance.entries()].map(([cur, amt]) => (
                              <span key={cur} className="chip chip-warn numeric text-[10px]">
                                {money(amt, cur)}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="text-right">
                        <Link href={`/app/customers/${c.id}`} className="btn btn-ghost btn-sm">
                          <Icon name="chevron" size={13} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </Table>
            )}
          </Panel>
        </div>

        <Panel className="scroll-mt-20">
          <div id="new" />
          <PanelHead title="Add a customer" subtitle="Only the name is required" icon="users" />
          {params.error === "name" && (
            <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2 text-[11.5px] text-[var(--danger)]">
              A customer name is required.
            </p>
          )}
          <form action={createCustomer} className="space-y-3">
            <Field label="Customer name">
              <input name="name" required className="input" placeholder="Chipo Ndlovu" maxLength={120} />
            </Field>
            <Field label="Company">
              <input name="company" className="input" placeholder="Mavambo Properties" maxLength={120} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone">
                <input name="phone" className="input" placeholder="+263 77 …" maxLength={40} />
              </Field>
              <Field label="Email">
                <input name="email" type="email" className="input" placeholder="accounts@…" maxLength={160} />
              </Field>
            </div>
            <Field label="Address">
              <input name="address" className="input" placeholder="12 Samora Machel Ave" maxLength={240} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="City">
                <input name="city" className="input" placeholder="Harare" maxLength={80} />
              </Field>
              <Field label="Tags">
                <input name="tags" className="input" placeholder="commercial, repeat" maxLength={200} />
              </Field>
            </div>
            <Field label="Notes">
              <textarea name="notes" className="textarea" rows={3} placeholder="Site access, billing preferences…" maxLength={2000} />
            </Field>
            <button className="btn btn-primary w-full" type="submit">
              Create customer
            </button>
          </form>
          <div className="mt-4 flex items-start gap-2 border-t border-[var(--border)] pt-3 text-[10.5px] text-[var(--faint)]">
            <Icon name="shield" size={12} className="mt-0.5 shrink-0" />
            Customer records are scoped to {tenant.business.name} only.
          </div>
        </Panel>
      </div>
    </div>
  );
}
