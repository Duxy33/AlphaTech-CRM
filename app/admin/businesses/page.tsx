import Link from "next/link";
import { Badge, PageHeader, Panel, PanelHead, Table } from "@/components/ui";
import { setBusinessActive } from "@/app/actions/admin";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { industryName } from "@/lib/catalog";
import { money } from "@/lib/money";

export const metadata = { title: "Businesses" };

export default async function AdminBusinessesPage() {
  const businesses = await prisma.business.findMany({
    include: {
      subscription: true,
      _count: { select: { memberships: true, customers: true, leads: true, jobs: true, invoices: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Tenants"
        title="Businesses"
        subtitle="Every workspace on AlphaTech. Suspending a business immediately blocks its members from signing in."
      />

      <Panel>
        <PanelHead title={`${businesses.length} workspaces`} subtitle="Record counts are tenant-reported aggregates only" />
        <Table head={["Business", "Industry / country", "Owner seats", "Records", "Plan", "Status", ""]}>
          {businesses.map((b) => (
            <tr key={b.id} id={b.slug}>
              <td>
                <p className="font-medium">{b.name}</p>
                <p className="text-[10px] text-[var(--faint)]">
                  {b.slug} · created {fmtDate(b.createdAt)}
                </p>
              </td>
              <td className="text-[11px] text-[var(--muted)]">
                {industryName(b.industry)}
                <p className="text-[10px] text-[var(--faint)]">{b.country} · {b.baseCurrency}</p>
              </td>
              <td className="numeric text-[11.5px] text-[var(--muted)]">{b._count.memberships}</td>
              <td className="text-[10.5px] text-[var(--faint)]">
                {b._count.customers} customers · {b._count.leads} leads
                <br />
                {b._count.jobs} jobs · {b._count.invoices} invoices
              </td>
              <td>
                {b.subscription ? (
                  <span className="flex flex-col">
                    <span className="text-[11px]">{b.subscription.plan}</span>
                    <span className="text-[9.5px] text-[var(--faint)]">
                      {money(b.subscription.priceCents, b.subscription.currency)} · {b.subscription.seats} seats
                    </span>
                  </span>
                ) : (
                  <span className="text-[10.5px] text-[var(--faint)]">none</span>
                )}
              </td>
              <td>
                <div className="flex flex-col gap-1">
                  <Badge value={b.isActive ? "ACTIVE" : "INACTIVE"} />
                  {b.subscription && <Badge value={b.subscription.status} />}
                </div>
              </td>
              <td>
                <form action={setBusinessActive}>
                  <input type="hidden" name="id" value={b.id} />
                  <button className={`btn btn-sm ${b.isActive ? "btn-danger" : ""}`} type="submit">
                    {b.isActive ? "Suspend" : "Reactivate"}
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </Table>
        <p className="mt-3 text-[10px] text-[var(--faint)]">
          Super Admin cannot open tenant financial records from this console. Support access to
          customer data requires a documented request and the tenant&apos;s consent.
        </p>
      </Panel>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Panel>
          <PanelHead title="Subscription changes" action={<Link href="/admin/subscriptions" className="btn btn-ghost btn-sm">Open</Link>} />
          <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">
            Plan, status and seat changes are performed on the subscription record so billing stays
            consistent with what the tenant sees in Settings.
          </p>
        </Panel>
        <Panel>
          <PanelHead title="Data retention" />
          <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">
            Suspending a business hides it from members but preserves its records. Deletion is not
            offered from this console — it requires a support process with the tenant&apos;s written
            instruction.
          </p>
        </Panel>
      </div>
    </div>
  );
}
