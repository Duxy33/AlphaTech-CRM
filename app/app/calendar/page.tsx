import Link from "next/link";
import { Icon } from "@/components/icons";
import { Badge, Empty, PageHeader, Panel, PanelHead } from "@/components/ui";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { completeActivity } from "@/app/actions/crm";
import { fmtDate, fmtTime } from "@/lib/format";
import { money } from "@/lib/money";

export const metadata = { title: "Calendar" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const tenant = await guard("ops.view");
  const params = await searchParams;
  const now = new Date();
  const [yearRaw, monthRaw] = (params.month ?? `${now.getFullYear()}-${now.getMonth() + 1}`).split("-");
  const year = Number.parseInt(yearRaw, 10) || now.getFullYear();
  const monthIndex = Math.min(11, Math.max(0, (Number.parseInt(monthRaw, 10) || now.getMonth() + 1) - 1));

  const rangeStart = new Date(year, monthIndex, 1);
  const rangeEnd = new Date(year, monthIndex + 1, 1);
  const prev = new Date(year, monthIndex - 1, 1);
  const next = new Date(year, monthIndex + 1, 1);
  const monthParam = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}`;

  const [jobs, activities] = await Promise.all([
    prisma.job.findMany({
      where: {
        businessId: tenant.business.id,
        OR: [
          { scheduledStart: { gte: rangeStart, lt: rangeEnd } },
          { scheduledEnd: { gte: rangeStart, lt: rangeEnd } },
        ],
      },
      include: { customer: true },
      orderBy: { scheduledStart: "asc" },
    }),
    prisma.activity.findMany({
      where: { businessId: tenant.business.id, dueAt: { gte: rangeStart, lt: rangeEnd } },
      include: { lead: true },
      orderBy: { dueAt: "asc" },
    }),
  ]);

  const firstDay = new Date(year, monthIndex, 1);
  const leading = (firstDay.getDay() + 6) % 7; // Monday-first grid
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const dayMatches = (d: Date, day: number) =>
    d.getFullYear() === year && d.getMonth() === monthIndex && d.getDate() === day;

  const upcoming = activities.filter((a) => !a.completedAt && a.dueAt && a.dueAt >= now).slice(0, 6);
  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(firstDay);

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Calendar"
        subtitle="Scheduled jobs and follow-ups in one agenda. Month view uses the workspace timezone: Africa/Harare."
        actions={
          <div className="flex items-center gap-1.5">
            <Link href={`/app/calendar?month=${monthParam(prev)}`} className="btn btn-sm">
              <Icon name="chevron" size={13} className="rotate-180" />
            </Link>
            <span className="chip">{monthLabel}</span>
            <Link href={`/app/calendar?month=${monthParam(next)}`} className="btn btn-sm">
              <Icon name="chevron" size={13} />
            </Link>
          </div>
        }
      />

      <div className="grid gap-3 xl:grid-cols-[1.7fr_1fr]">
        <Panel padded={false} className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--border)]">
            {WEEKDAYS.map((d) => (
              <div key={d} className="px-2 py-2 text-center text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((day, i) => {
              const dayJobs = day ? jobs.filter((j) => j.scheduledStart && dayMatches(new Date(j.scheduledStart), day)) : [];
              const dayActs = day ? activities.filter((a) => a.dueAt && dayMatches(new Date(a.dueAt), day)) : [];
              const isToday = day ? dayMatches(now, day) : false;
              return (
                <div
                  key={i}
                  className="cal-cell"
                  style={isToday ? { background: "color-mix(in srgb, var(--accent) 6%, transparent)" } : undefined}
                >
                  {day && (
                    <>
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className="numeric text-[10px]"
                          style={{ color: isToday ? "var(--accent)" : "var(--faint)", fontWeight: isToday ? 600 : 400 }}
                        >
                          {day}
                        </span>
                        {isToday && <span className="h-1 w-1 rounded-full bg-[var(--accent)]" />}
                      </div>
                      <div className="space-y-1">
                        {dayJobs.slice(0, 2).map((j) => (
                          <Link
                            key={j.id}
                            href={`/app/jobs/${j.id}`}
                            className="block truncate rounded-[4px] border-l-2 px-1 py-0.5 text-[9px] leading-tight"
                            style={{
                              borderColor: "var(--accent)",
                              background: "color-mix(in srgb, var(--accent) 10%, transparent)",
                            }}
                            title={`${j.title} · ${j.status}`}
                          >
                            {fmtTime(j.scheduledStart)} {j.title}
                          </Link>
                        ))}
                        {dayActs.slice(0, 2).map((a) => (
                          <div
                            key={a.id}
                            className="truncate rounded-[4px] border-l-2 px-1 py-0.5 text-[9px] leading-tight"
                            style={{ borderColor: "var(--info)", background: "color-mix(in srgb, var(--info) 10%, transparent)" }}
                            title={a.subject}
                          >
                            {fmtTime(a.dueAt)} {a.subject}
                          </div>
                        ))}
                        {dayJobs.length + dayActs.length > 4 && (
                          <p className="text-[8.5px] text-[var(--faint)]">+{dayJobs.length + dayActs.length - 4} more</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Scheduled jobs" subtitle={`${jobs.length} this month`} />
            {jobs.length === 0 ? (
              <Empty icon="briefcase" title="Nothing scheduled" hint="New jobs with a scheduled start appear in this month." />
            ) : (
              <ul className="space-y-2">
                {jobs.slice(0, 8).map((j) => (
                  <li key={j.id}>
                    <Link
                      href={`/app/jobs/${j.id}`}
                      className="flex items-start justify-between gap-2 rounded-[10px] border border-[var(--border)] p-2.5 hover:border-[var(--border-strong)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[11.5px] font-medium">{j.title}</p>
                        <p className="text-[10px] text-[var(--faint)]">
                          {fmtDate(j.scheduledStart)} · {fmtTime(j.scheduledStart)} · {j.customer?.name ?? "No customer"}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge value={j.status} />
                        <p className="numeric mt-1 text-[10px] text-[var(--faint)]">
                          {money(j.contractValueCents, j.currency, { compact: true })}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Follow-ups" subtitle="Due this month" action={<Link href="/app/leads" className="btn btn-ghost btn-sm">Leads</Link>} />
            {activities.length === 0 ? (
              <Empty icon="clock" title="No follow-ups" hint="Add activities from a lead or customer record." />
            ) : (
              <ul className="space-y-1.5">
                {activities.slice(0, 8).map((a) => (
                  <li key={a.id} className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[11px] ${a.completedAt ? "text-[var(--faint)] line-through" : ""}`}>{a.subject}</p>
                      <p className="text-[9.5px] text-[var(--faint)]">
                        {fmtDate(a.dueAt)} · {a.lead?.name ?? a.type.toLowerCase()}
                      </p>
                    </div>
                    <form action={completeActivity}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="btn btn-ghost btn-sm px-1.5" type="submit" title="Toggle complete">
                        <Icon name="check" size={11} />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Next up" subtitle="Uncompleted, from today" />
            {upcoming.length === 0 ? (
              <p className="text-[11.5px] text-[var(--faint)]">Nothing upcoming. Schedule follow-ups from a lead.</p>
            ) : (
              <ul className="space-y-1.5">
                {upcoming.map((a) => (
                  <li key={a.id} className="flex items-center justify-between text-[11px]">
                    <span className="truncate text-[var(--muted)]">{a.subject}</span>
                    <span className="numeric shrink-0 text-[9.5px] text-[var(--faint)]">{fmtDate(a.dueAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
