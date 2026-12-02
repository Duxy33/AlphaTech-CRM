import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Callout } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireTenant } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NAV_GROUPS } from "@/lib/nav";
import { can } from "@/lib/rbac";
import { effectiveInvoiceStatus } from "@/lib/finance";
import { billingState } from "@/lib/subscription";
import { fmtDate } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const tenant = await requireTenant();

  const [openLeads, unread, invoices, billing] = await Promise.all([
    prisma.lead.count({ where: { businessId: tenant.business.id, stage: { notIn: ["WON", "LOST"] } } }),
    prisma.conversation.aggregate({ where: { businessId: tenant.business.id }, _sum: { unread: true } }),
    prisma.invoice.findMany({
      where: { businessId: tenant.business.id, status: { in: ["SENT", "PARTIALLY_PAID", "OVERDUE"] } },
      select: { status: true, dueDate: true, totalCents: true, amountPaidCents: true },
    }),
    billingState(tenant.business.id),
  ]);

  const overdue = invoices.filter((i) => effectiveInvoiceStatus(i) === "OVERDUE").length;

  const groups = NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.items
      .filter((item) => !item.permission || can(tenant.role, item.permission))
      .map(({ href, label, icon, badge }) => ({ href, label, icon, badge })),
  })).filter((g) => g.items.length > 0);

  if (groups.length === 0) redirect("/onboarding");

  return (
    <AppShell
      tenant={{
        user: tenant.user,
        business: tenant.business,
        role: tenant.role,
        memberships: tenant.memberships,
      }}
      groups={groups}
      counts={{ leads: openLeads, invoices: overdue, inbox: unread._sum.unread ?? 0 }}
      themeControl={<ThemeToggle compact />}
    >
      {billing.blocked ? (
        <div className="mb-3">
          <Callout tone="warn" title="Workspace is read-only">
            {billing.reason} Existing records remain available to view and export; new work is
            paused until the plan is restored.
          </Callout>
        </div>
      ) : billing.status === "TRIAL" && billing.daysLeft !== null && billing.daysLeft <= 3 ? (
        <div className="mb-3">
          <Callout tone="warn" title="Trial ending soon">
            {billing.daysLeft <= 0
              ? "Your trial has ended."
              : `${billing.daysLeft} day${billing.daysLeft === 1 ? "" : "s"} left in the free trial.`}{" "}
            {billing.trialEndsAt ? `Trial ends ${fmtDate(billing.trialEndsAt)}. ` : ""}Contact AlphaTech to
            choose a plan and keep recording new work.
          </Callout>
        </div>
      ) : null}
      {children}
    </AppShell>
  );
}
