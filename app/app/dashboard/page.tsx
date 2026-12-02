import Link from "next/link";
import { Icon } from "@/components/icons";
import { AreaChart } from "@/components/charts";
import { Avatar, Badge, Empty, LinkButton, Panel, PanelHead, Progress, Stat } from "@/components/ui";
import { requireTenant } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { effectiveInvoiceStatus, getRateMap, outstandingCents, toBase } from "@/lib/finance";
import { fmtShort, fmtTime, lastMonths, monthStart } from "@/lib/format";
import { money, percent } from "@/lib/money";
import { LEAD_STAGES, stageMeta } from "@/lib/catalog";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const tenant = await requireTenant();
  const businessId = tenant.business.id;
  const base = tenant.business.baseCurrency;
  const rates = await getRateMap(businessId, base);

  const now = new Date();
  const startOfMonth = monthStart(now);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd = new Date(todayStart.getTime() + 86_400_000);
  const months = lastMonths(12);

  const [leads, invoices, payments, jobs, activities, notifications, conversations, members] = await Promise.all([
    prisma.lead.findMany({
      where: { businessId },
      include: { customer: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.invoice.findMany({ where: { businessId }, include: { customer: true } }),
    prisma.payment.findMany({
      where: { businessId, receivedAt: { gte: months[0].start } },
      orderBy: { receivedAt: "desc" },
    }),
    prisma.job.findMany({
      where: { businessId, status: { in: ["SCHEDULED", "IN_PROGRESS", "ON_HOLD"] } },
      include: { customer: true },
      orderBy: { scheduledStart: "asc" },
      take: 6,
    }),
    prisma.activity.findMany({
      where: { businessId, completedAt: null },
      orderBy: { dueAt: "asc" },
      take: 12,
    }),
    prisma.notification.findMany({
      where: { businessId, readAt: null },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    prisma.conversation.findMany({
      where: { businessId, unread: { gt: 0 } },
      include: { customer: true },
      orderBy: { lastMessageAt: "desc" },
      take: 4,
    }),
    prisma.membership.findMany({
      where: { businessId, isActive: true },
      include: { user: true },
    }),
  ]);

  // ---- collected this month (converted only with a recorded rate)
  const collectedThisMonth = payments
    .filter((p) => p.receivedAt >= startOfMonth)
    .reduce((sum, p) => sum + (toBase(p.amountCents, p.currency, rates) ?? 0), 0);
  const unconvertedPayments = payments.filter(
    (p) => p.receivedAt >= startOfMonth && toBase(p.amountCents, p.currency, rates) === null
  ).length;

  // ---- pipeline
  const openLeads = leads.filter((l) => !["WON", "LOST"].includes(l.stage));
  const openPipeline = openLeads.reduce((s, l) => s + (toBase(l.valueCents, l.currency, rates) ?? 0), 0);
  const weighted = openLeads.reduce((s, l) => {
    const baseValue = toBase(l.valueCents, l.currency, rates);
    return baseValue === null ? s : s + Math.round((baseValue * (l.probability || stageMeta(l.stage).probability)) / 100);
  }, 0);

  const closed = leads.filter((l) => ["WON", "LOST"].includes(l.stage));
  const won = closed.filter((l) => l.stage === "WON");
  const winRate = closed.length ? Math.round((won.length / closed.length) * 100) : 0;

  // ---- receivables
  const receivableInvoices = invoices.filter((i) => ["SENT", "PARTIALLY_PAID", "OVERDUE"].includes(i.status));
  const overdueInvoices = receivableInvoices
    .map((i) => ({ ...i, derived: effectiveInvoiceStatus(i) }))
    .filter((i) => i.derived === "OVERDUE");
  const overdueValue = overdueInvoices.reduce((s, i) => s + (toBase(outstandingCents(i), i.currency, rates) ?? 0), 0);

  // ---- revenue chart (payments per month, base-converted)
  const chart = months.map((m) => ({
    label: m.label,
    value: payments
      .filter((p) => {
        const d = new Date(p.receivedAt);
        return d.getFullYear() === m.start.getFullYear() && d.getMonth() === m.start.getMonth();
      })
      .reduce((s, p) => s + (toBase(p.amountCents, p.currency, rates) ?? 0), 0),
  }));

  // ---- pipeline by stage
  const stageRows = LEAD_STAGES.filter((s) => !["WON", "LOST"].includes(s.value)).map((s) => {
    const list = openLeads.filter((l) => l.stage === s.value);
    const value = list.reduce((sum, l) => sum + (toBase(l.valueCents, l.currency, rates) ?? 0), 0);
    return { ...s, count: list.length, value };
  });
  const maxStage = Math.max(...stageRows.map((s) => s.value), 1);

  // ---- next best move
  const nextBest = [...openLeads].sort((a, b) => {
    const av = (toBase(a.valueCents, a.currency, rates) ?? 0) * a.probability;
    const bv = (toBase(b.valueCents, b.currency, rates) ?? 0) * b.probability;
    return bv - av;
  })[0];

  // ---- agenda
  const todays = activities.filter((a) => a.dueAt && a.dueAt >= todayStart && a.dueAt < todayEnd);
  const overdueActivities = activities.filter((a) => a.dueAt && a.dueAt < todayStart);
  const agenda = [...todays, ...overdueActivities].slice(0, 5);

  // ---- leaderboard (won deals by owner)
  const leaderboard = members
    .map((m) => {
      const owned = won.filter((l) => l.ownerId === m.userId);
      return {
        name: m.user.name,
        color: m.user.avatarColor,
        role: m.role,
        count: owned.length,
        value: owned.reduce((s, l) => s + (toBase(l.valueCents, l.currency, rates) ?? 0), 0),
      };
    })
    .filter((m) => m.count > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 4);

  // ---- closing soon
  const soon = openLeads
    .filter((l) => l.expectedCloseAt && l.expectedCloseAt.getTime() <= now.getTime() + 21 * 86_400_000)
    .sort((a, b) => (a.expectedCloseAt?.getTime() ?? 0) - (b.expectedCloseAt?.getTime() ?? 0))
    .slice(0, 4);

  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const jobCount = jobs.length;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-1.5">
            {tenant.business.name} ·{" "}
            {new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(now)}
          </p>
          <h1 className="display text-[30px] leading-none sm:text-[34px]">
            {greeting}, {tenant.user.name.split(" ")[0]}
          </h1>
          <p className="mt-2 text-[12.5px] text-[var(--muted)]">
            {todays.length} {todays.length === 1 ? "activity" : "activities"} today ·{" "}
            {overdueInvoices.length > 0 ? (
              <span style={{ color: "var(--danger)" }}>{overdueInvoices.length} overdue invoices</span>
            ) : (
              "no overdue invoices"
            )}{" "}
            · {jobCount} active {jobCount === 1 ? "job" : "jobs"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/app/leads#new" variant="solid">
            <Icon name="plus" size={14} /> New lead
          </LinkButton>
          <LinkButton href="/app/invoices#new" variant="primary">
            New invoice
          </LinkButton>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Collected this month"
          value={money(collectedThisMonth, base, { compact: true })}
          hint={
            unconvertedPayments > 0
              ? `${unconvertedPayments} payment(s) need an exchange rate`
              : `vs target ${money(tenant.business.targetCents, base, { compact: true })}`
          }
          tone="accent"
          icon="wallet"
        />
        <Stat
          label="Open pipeline"
          value={money(openPipeline, base, { compact: true })}
          hint={`${openLeads.length} open ${openLeads.length === 1 ? "deal" : "deals"}`}
          icon="funnel"
        />
        <Stat
          label="Weighted forecast"
          value={money(weighted, base, { compact: true })}
          hint="Stage probability applied"
          icon="target"
        />
        <Stat
          label="Win rate"
          value={`${winRate}%`}
          hint={`${won.length} of ${closed.length} closed deals won`}
          tone={winRate >= 50 ? "ok" : "default"}
          icon="chart"
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.65fr_1fr]">
        <div className="space-y-3">
          <Panel>
            <PanelHead
              title="Revenue collected"
              subtitle="Last 12 months of recorded payments, converted to your base currency"
              action={
                <LinkButton href="/app/reports">
                  Reports <Icon name="arrow" size={12} />
                </LinkButton>
              }
            />
            <div className="mb-2 flex flex-wrap items-center gap-4 text-[11px] text-[var(--faint)]">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-3 rounded-full" style={{ background: "var(--accent)" }} /> Collected
              </span>
              {tenant.business.targetCents > 0 && (
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-3 rounded-full" style={{ background: "var(--info)" }} /> Monthly target
                </span>
              )}
              <span className="ml-auto numeric">
                {money(
                  chart.reduce((s, c) => s + c.value, 0),
                  base,
                  { compact: true }
                )}{" "}
                total
              </span>
            </div>
            <AreaChart data={chart} currency={base} target={tenant.business.targetCents || undefined} />
          </Panel>

          <Panel>
            <PanelHead
              title="Pipeline by stage"
              subtitle="Open value per stage · base currency conversion applied where recorded"
              action={
                <LinkButton href="/app/pipeline">
                  Open board <Icon name="arrow" size={12} />
                </LinkButton>
              }
            />
            {stageRows.every((s) => s.count === 0) ? (
              <Empty
                icon="funnel"
                title="No open deals yet"
                hint="Capture an enquiry and it will appear here as a New deal."
                action={
                  <LinkButton href="/app/leads#new" variant="primary">
                    Add a lead
                  </LinkButton>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {stageRows.map((s) => (
                  <Link
                    key={s.value}
                    href={`/app/pipeline?stage=${s.value}`}
                    className="block rounded-[10px] px-2 py-1.5 transition hover:bg-[var(--panel)]"
                  >
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[12px]">
                      <span className="flex items-center gap-1.5">
                        {s.label}
                        <span className="numeric text-[10.5px] text-[var(--faint)]">{s.count}</span>
                      </span>
                      <span className="numeric text-[11.5px] text-[var(--muted)]">
                        {money(s.value, base, { compact: true })}
                      </span>
                    </div>
                    <div className="progress">
                      <span style={{ width: `${Math.max(2, (s.value / maxStage) * 100)}%` }} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Panel>

          <Panel>
            <PanelHead
              title="Active jobs"
              subtitle="Scheduled and in-progress work"
              action={
                <LinkButton href="/app/jobs">
                  All jobs <Icon name="arrow" size={12} />
                </LinkButton>
              }
            />
            {jobs.length === 0 ? (
              <Empty icon="briefcase" title="No active jobs" hint="Jobs created from accepted quotations appear here." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Job</th>
                      <th>Customer</th>
                      <th>Status</th>
                      <th>Progress</th>
                      <th className="text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.map((j) => (
                      <tr key={j.id}>
                        <td>
                          <Link href={`/app/jobs/${j.id}`} className="font-medium hover:text-[var(--accent)]">
                            {j.title}
                          </Link>
                          <p className="mt-0.5 text-[10.5px] text-[var(--faint)]">
                            {j.scheduledStart ? fmtShort(j.scheduledStart) : "Unscheduled"}
                          </p>
                        </td>
                        <td className="text-[var(--muted)]">{j.customer?.name ?? "—"}</td>
                        <td>
                          <Badge value={j.status} />
                        </td>
                        <td className="w-[110px]">
                          <div className="flex items-center gap-2">
                            <Progress value={j.progress} />
                            <span className="numeric text-[10.5px] text-[var(--faint)]">{j.progress}%</span>
                          </div>
                        </td>
                        <td className="numeric text-right">{money(j.contractValueCents, j.currency, { compact: true })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          {nextBest && (
            <Panel className="relative overflow-hidden">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{ background: "radial-gradient(340px 140px at 100% 0%, color-mix(in srgb, var(--accent) 14%, transparent), transparent)" }}
              />
              <p className="eyebrow relative mb-2">Next best move</p>
              <h3 className="relative text-[15px] font-medium">{nextBest.name}</h3>
              <p className="relative mt-0.5 text-[11.5px] text-[var(--faint)]">
                {nextBest.company ?? nextBest.customer?.name ?? "Direct enquiry"} · {nextBest.stage.toLowerCase()}
                {nextBest.expectedCloseAt ? ` · closes ${fmtShort(nextBest.expectedCloseAt)}` : ""}
              </p>
              <div className="relative mt-3 flex items-end justify-between">
                <p className="numeric text-[22px] font-medium" style={{ color: "var(--accent)" }}>
                  {money(nextBest.valueCents, nextBest.currency)}
                </p>
                <span className="chip">{nextBest.probability}% likely</span>
              </div>
              <div className="relative mt-3 flex gap-2">
                <Link href={`/app/leads/${nextBest.id}`} className="btn btn-sm flex-1">
                  Open deal
                </Link>
                <Link href={`/app/pipeline?stage=${nextBest.stage}`} className="btn btn-sm">
                  Board
                </Link>
              </div>
            </Panel>
          )}

          <Panel>
            <PanelHead
              title="Today"
              subtitle={`${agenda.length} to action`}
              action={
                <LinkButton href="/app/calendar">
                  Agenda <Icon name="arrow" size={12} />
                </LinkButton>
              }
            />
            {agenda.length === 0 ? (
              <Empty icon="check" title="Nothing due" hint="Activities and follow-ups scheduled for today appear here." />
            ) : (
              <ul className="space-y-2">
                {agenda.map((a) => (
                  <li key={a.id} className="flex items-start gap-2.5 rounded-[10px] border border-[var(--border)] p-2.5">
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                      style={{
                        background: a.dueAt && a.dueAt < todayStart ? "color-mix(in srgb, var(--danger) 14%, transparent)" : "color-mix(in srgb, var(--accent) 14%, transparent)",
                        color: a.dueAt && a.dueAt < todayStart ? "var(--danger)" : "var(--accent)",
                      }}
                    >
                      <Icon name={a.type === "CALL" ? "phone" : a.type === "EMAIL" ? "mail" : "clock"} size={10} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-medium">{a.subject}</p>
                      <p className="mt-0.5 text-[10px] text-[var(--faint)]">
                        {a.dueAt ? fmtTime(a.dueAt) : "No time"} · {a.type.toLowerCase().replace("_", " ")}
                        {a.dueAt && a.dueAt < todayStart ? " · overdue" : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Leaderboard" subtitle="Won value this period" action={<LinkButton href="/app/employees">Team</LinkButton>} />
            {leaderboard.length === 0 ? (
              <Empty icon="users" title="No won deals yet" hint="Won leads are attributed to their owner here." />
            ) : (
              <ul className="space-y-2.5">
                {leaderboard.map((m, i) => (
                  <li key={m.name} className="flex items-center gap-2.5">
                    <span className="numeric w-3 text-[10px] text-[var(--faint)]">{i + 1}</span>
                    <Avatar name={m.name} color={m.color} size={26} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-medium">{m.name}</p>
                      <p className="text-[9.5px] text-[var(--faint)]">
                        {m.count} won · {m.role.replaceAll("_", " ").toLowerCase()}
                      </p>
                    </div>
                    <span className="numeric text-[11px] text-[var(--accent)]">{money(m.value, base, { compact: true })}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Closing soon" subtitle="Expected in the next 3 weeks" action={<LinkButton href="/app/pipeline">All</LinkButton>} />
            {soon.length === 0 ? (
              <Empty icon="calendar" title="Nothing closing soon" hint="Set expected close dates on leads to track this." />
            ) : (
              <ul className="space-y-2">
                {soon.map((l) => (
                  <li key={l.id}>
                    <Link
                      href={`/app/leads/${l.id}`}
                      className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] p-2.5 transition hover:border-[var(--border-strong)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[11.5px] font-medium">{l.name}</p>
                        <p className="text-[10px] text-[var(--faint)]">
                          {stageMeta(l.stage).label} · {fmtShort(l.expectedCloseAt)}
                        </p>
                      </div>
                      <span className="numeric text-[11px]">{money(l.valueCents, l.currency, { compact: true })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <div id="alerts" className="scroll-mt-20" />
            <PanelHead
              title="Alerts"
              subtitle="Unread notifications"
              action={
                notifications.length > 0 ? (
                  <form action="/api/notifications/read" method="post">
                    <button className="btn btn-ghost btn-sm" type="submit">
                      Mark read
                    </button>
                  </form>
                ) : undefined
              }
            />
            {notifications.length === 0 && conversations.length === 0 ? (
              <Empty icon="bell" title="All clear" hint="Alerts about overdue money, automation runs and assignments appear here." />
            ) : (
              <ul className="space-y-2">
                {notifications.map((n) => (
                  <li key={n.id} className="rounded-[10px] border border-[var(--border)] p-2.5">
                    <p className="text-[11.5px] font-medium">{n.title}</p>
                    {n.body && <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--faint)]">{n.body}</p>}
                  </li>
                ))}
                {conversations.map((c) => (
                  <li key={c.id}>
                    <Link href="/app/inbox" className="flex items-center gap-2 rounded-[10px] border border-[var(--border)] p-2.5 text-[11px] hover:border-[var(--border-strong)]">
                      <Icon name="inbox" size={12} className="text-[var(--accent)]" />
                      <span className="truncate">{c.subject}</span>
                      <span className="ml-auto chip chip-accent text-[9px]">{c.unread} new</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex items-center gap-2.5">
          <Icon name="shield" size={15} className="text-[var(--ok)]" />
          <p className="text-[11.5px] text-[var(--muted)]">
            {percent(won.length, Math.max(1, closed.length))}% of closed deals won
            {overdueValue > 0 ? ` · ${money(overdueValue, base)} overdue receivables` : " · receivables current"}
          </p>
        </div>
        <div className="flex gap-2">
          <LinkButton href="/app/reports">Financial reports</LinkButton>
          <LinkButton href="/app/ai-assistant" variant="solid">
            <Icon name="sparkles" size={13} /> Ask the assistant
          </LinkButton>
        </div>
      </Panel>
    </div>
  );
}
