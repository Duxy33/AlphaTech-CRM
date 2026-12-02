import Link from "next/link";
import { Icon } from "@/components/icons";
import { Badge, Empty, PageHeader, Panel, PanelHead, Stat, Table } from "@/components/ui";
import { prisma } from "@/lib/db";
import { fmtDate, fmtDateTime, monthStart } from "@/lib/format";
import { money } from "@/lib/money";
import { PLAN } from "@/lib/plans";
import { industryName } from "@/lib/catalog";

export const metadata = { title: "Platform overview" };

export default async function AdminDashboard() {
  const [businesses, users, subscriptions, inquiries, audit, leads, invoices] = await Promise.all([
    prisma.business.findMany({ include: { _count: { select: { memberships: true, customers: true, jobs: true } } } }),
    prisma.user.count(),
    prisma.subscription.findMany(),
    prisma.contactInquiry.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 10, include: { business: { select: { name: true } } } }),
    prisma.lead.count(),
    prisma.invoice.count(),
  ]);

  const activeSubs = subscriptions.filter((s) => s.status === "ACTIVE" || s.status === "TRIAL");
  const mrr = activeSubs.reduce((s, x) => {
    const plan = PLAN[x.plan as keyof typeof PLAN] ?? PLAN.STARTER;
    return s + (x.priceCents || plan.priceCents);
  }, 0);
  const trialCount = subscriptions.filter((s) => s.status === "TRIAL").length;
  const pastDue = subscriptions.filter((s) => s.status === "PAST_DUE").length;
  const newInquiries = inquiries.filter((i) => i.status === "NEW").length;
  const signupsThisMonth = await prisma.business.count({ where: { createdAt: { gte: monthStart() } } });

  return (
    <div>
      <PageHeader
        eyebrow="AlphaTech platform"
        title="Super Admin overview"
        subtitle="Every tenant, subscription and platform-level event. Super Admin does not read customer financial records from here."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Businesses" value={String(businesses.length)} hint={`${businesses.filter((b) => b.isActive).length} active · ${signupsThisMonth} new this month`} tone="accent" icon="building" />
        <Stat label="Platform users" value={String(users)} hint={`${leads} leads · ${invoices} invoices across tenants`} icon="users" />
        <Stat label="Recurring revenue" value={money(mrr, "USD", { compact: true })} hint={`${activeSubs.length} active subscriptions`} icon="receipt" />
        <Stat label="Trials" value={String(trialCount)} hint={pastDue ? `${pastDue} past due` : "No past-due accounts"} tone={trialCount > 0 ? "default" : "ok"} icon="clock" />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.5fr_1fr]">
        <Panel>
          <PanelHead
            title="Businesses"
            subtitle="Tenants on the platform"
            action={<Link href="/admin/businesses" className="btn btn-ghost btn-sm">Manage</Link>}
          />
          <Table head={["Business", "Industry", "Plan", "Members", "Created"]}>
            {businesses.map((b) => {
              const sub = subscriptions.find((s) => s.businessId === b.id);
              return (
                <tr key={b.id}>
                  <td>
                    <Link href={`/admin/businesses#${b.slug}`} className="font-medium hover:text-[var(--accent)]">
                      {b.name}
                    </Link>
                    {!b.isActive && <span className="chip chip-danger ml-2 text-[9px]">suspended</span>}
                  </td>
                  <td className="text-[11px] text-[var(--muted)]">{industryName(b.industry)}</td>
                  <td>
                    <span className="flex items-center gap-1.5">
                      <Badge value={sub?.status ?? "TRIAL"} />
                      <span className="text-[10px] text-[var(--faint)]">{sub?.plan ?? "—"}</span>
                    </span>
                  </td>
                  <td className="numeric text-[11.5px] text-[var(--muted)]">{b._count.memberships}</td>
                  <td className="text-[10.5px] text-[var(--faint)]">{fmtDate(b.createdAt)}</td>
                </tr>
              );
            })}
          </Table>
        </Panel>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Website enquiries" subtitle={`${newInquiries} new`} action={<Link href="/admin/settings" className="btn btn-ghost btn-sm">Triage</Link>} />
            {inquiries.length === 0 ? (
              <Empty icon="mail" title="No enquiries" hint="Contact form submissions appear here." />
            ) : (
              <ul className="space-y-2">
                {inquiries.slice(0, 5).map((i) => (
                  <li key={i.id} className="rounded-lg border border-[var(--border)] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[11.5px] font-medium">{i.name}</p>
                      <Badge value={i.status} />
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-[var(--faint)]">{i.email} · {industryName(i.industry ?? "other")}</p>
                    <p className="mt-1 line-clamp-2 text-[10.5px] text-[var(--muted)]">{i.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Recent platform activity" icon="shield" />
            {audit.length === 0 ? (
              <p className="text-[11px] text-[var(--faint)]">No audit entries yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {audit.map((a) => (
                  <li key={a.id} className="flex items-start gap-2 border-b border-[var(--border)] pb-1.5 text-[10.5px] last:border-0">
                    <Icon name="chevron" size={10} className="mt-0.5 shrink-0 text-[var(--faint)]" />
                    <div className="min-w-0">
                      <p className="truncate">{a.action}</p>
                      <p className="text-[9px] text-[var(--faint)]">
                        {a.actorName ?? "System"} · {a.business?.name ?? "platform"} · {fmtDateTime(a.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel className="mt-3">
        <PanelHead title="Platform governance" subtitle="What Super Admin can and cannot do" icon="shield" />
        <div className="grid gap-3 sm:grid-cols-2">
          <ul className="space-y-1.5 text-[11.5px] text-[var(--muted)]">
            {["Suspend or reactivate a business", "Change a subscription plan, status and seats", "Suspend users and grant Super Admin", "Triage website enquiries"].map((x) => (
              <li key={x} className="flex gap-2"><Icon name="check" size={12} className="mt-0.5 text-[var(--ok)]" />{x}</li>
            ))}
          </ul>
          <ul className="space-y-1.5 text-[11.5px] text-[var(--muted)]">
            {["Read a tenant's invoices or payments", "Edit tenant records", "Sign in as another business's member", "Delete a tenant's data from this console"].map((x) => (
              <li key={x} className="flex gap-2"><Icon name="x" size={12} className="mt-0.5 text-[var(--danger)]" />{x}</li>
            ))}
          </ul>
        </div>
      </Panel>
    </div>
  );
}
