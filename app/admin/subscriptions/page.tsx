import { Badge, PageHeader, Panel, PanelHead, Table } from "@/components/ui";
import { updateSubscription } from "@/app/actions/admin";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { money } from "@/lib/money";
import { PLANS } from "@/lib/catalog";

export const metadata = { title: "Subscriptions" };

export default async function AdminSubscriptionsPage() {
  const subscriptions = await prisma.subscription.findMany({
    include: { business: { select: { name: true, slug: true, isActive: true } } },
    orderBy: { createdAt: "desc" },
  });

  const mrr = subscriptions
    .filter((s) => s.status === "ACTIVE")
    .reduce((sum, s) => sum + s.priceCents, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Billing"
        title="Subscriptions"
        subtitle={`${subscriptions.length} records · ${money(mrr, "USD")} monthly recurring from active plans`}
      />

      <div className="mb-3 grid gap-3 sm:grid-cols-4">
        {(["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED"] as const).map((status) => (
          <Panel key={status} className="py-3.5">
            <p className="eyebrow">{status.replaceAll("_", " ").toLowerCase()}</p>
            <p className="numeric mt-1.5 text-[20px] font-medium">
              {subscriptions.filter((s) => s.status === status).length}
            </p>
          </Panel>
        ))}
      </div>

      <Panel>
        <PanelHead title="All subscriptions" subtitle="Update plan, status and seats" />
        <Table head={["Business", "Plan", "Status", "Seats", "Price", "Period end", "Update"]}>
          {subscriptions.map((s) => (
            <tr key={s.id}>
              <td>
                <p className="font-medium">{s.business.name}</p>
                <p className="text-[10px] text-[var(--faint)]">
                  {s.business.slug} {s.business.isActive ? "" : "· suspended"}
                </p>
              </td>
              <td>
                <span className="chip text-[10px]">{s.plan}</span>
              </td>
              <td><Badge value={s.status} /></td>
              <td className="numeric text-[11.5px]">{s.seats}</td>
              <td className="numeric text-[11px]">{money(s.priceCents, s.currency)}</td>
              <td className="text-[10.5px] text-[var(--faint)]">
                {s.status === "TRIAL" ? fmtDate(s.trialEndsAt) : fmtDate(s.currentPeriodEnd)}
              </td>
              <td>
                <form action={updateSubscription} className="flex flex-wrap items-center gap-1">
                  <input type="hidden" name="businessId" value={s.businessId} />
                  <select name="plan" defaultValue={s.plan} className="select h-7 w-[92px] py-0 text-[10px]">
                    {PLANS.map((p) => (
                      <option key={p.id} value={p.id}>{p.id}</option>
                    ))}
                  </select>
                  <select name="status" defaultValue={s.status} className="select h-7 w-[92px] py-0 text-[10px]">
                    {["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED"].map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </select>
                  <input name="seats" defaultValue={s.seats} className="input h-7 w-[52px] px-1 py-0 text-[10px]" inputMode="numeric" />
                  <button className="btn btn-sm h-7 px-2" type="submit">Save</button>
                </form>
              </td>
            </tr>
          ))}
        </Table>
        <p className="mt-3 text-[10px] text-[var(--faint)]">
          Prices shown are the stored subscription price. Plan reference prices:{" "}
          {PLANS.map((p) => `${p.id} ${p.priceCents ? money(p.priceCents, p.currency) : "custom"}`).join(" · ")}.
        </p>
      </Panel>
    </div>
  );
}
