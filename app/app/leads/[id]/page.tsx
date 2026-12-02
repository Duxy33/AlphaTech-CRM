import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, Progress, SelectField, Stat } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { assignLead, completeActivity, convertLeadToCustomer, createActivity, updateLeadStage } from "@/app/actions/crm";
import { LEAD_STAGES, stageMeta } from "@/lib/catalog";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { money } from "@/lib/money";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tenant = await guard("crm.view");

  const lead = await prisma.lead.findFirst({
    where: { id, businessId: tenant.business.id },
    include: {
      customer: true,
      activities: { orderBy: { createdAt: "desc" }, take: 8 },
      quotations: { orderBy: { issueDate: "desc" }, take: 5 },
      conversations: { orderBy: { lastMessageAt: "desc" }, take: 3 },
    },
  });

  if (!lead) notFound();

  const members = await prisma.membership.findMany({
    where: { businessId: tenant.business.id, isActive: true },
    include: { user: { select: { id: true, name: true } } },
  });

  const score = Math.min(100, Math.round((lead.probability || 0) * 0.7 + (lead.valueCents > 0 ? 20 : 0) + (lead.email ? 5 : 0) + (lead.phone ? 5 : 0)));

  return (
    <div>
      <PageHeader
        eyebrow="Lead"
        title={lead.name}
        subtitle={[lead.company, lead.email, lead.phone].filter(Boolean).join(" · ")}
        actions={
          <>
            {lead.customer ? (
              <Link href={`/app/customers/${lead.customer.id}`} className="btn btn-sm">
                <Icon name="users" size={13} /> View customer
              </Link>
            ) : (
              <form action={convertLeadToCustomer}>
                <input type="hidden" name="id" value={lead.id} />
                <button className="btn btn-sm" type="submit">
                  <Icon name="plus" size={13} /> Convert to customer
                </button>
              </form>
            )}
            <Link href={`/app/quotations?lead=${lead.id}#new`} className="btn btn-primary btn-sm">
              Create quotation
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Deal value" value={money(lead.valueCents, lead.currency)} hint={`${lead.probability}% probability`} tone="accent" icon="target" />
        <Stat label="Weighted" value={money(Math.round((lead.valueCents * lead.probability) / 100), lead.currency)} hint={stageMeta(lead.stage).label} icon="chart" />
        <Stat label="Expected close" value={fmtDate(lead.expectedCloseAt)} hint={lead.expectedCloseAt ? "Forecasted in pipeline" : "Not scheduled"} icon="calendar" />
        <Stat label="Lead score" value={`${score}/100`} hint={score > 70 ? "Strong fit" : "Needs qualification"} tone={score > 70 ? "ok" : "default"} icon="sparkles" />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-3">
          <Panel>
            <PanelHead title="Deal progress" subtitle="Moving to Won creates or links the customer" />
            <div className="mb-4 flex flex-wrap gap-1.5">
              {LEAD_STAGES.map((s) => {
                const active = s.value === lead.stage;
                const passed =
                  LEAD_STAGES.findIndex((x) => x.value === lead.stage) >= LEAD_STAGES.findIndex((x) => x.value === s.value) &&
                  !["LOST"].includes(lead.stage);
                return (
                  <form key={s.value} action={updateLeadStage}>
                    <input type="hidden" name="id" value={lead.id} />
                    <input type="hidden" name="stage" value={s.value} />
                    <button
                      type="submit"
                      className={`chip ${active ? "chip-accent" : passed ? "chip-ok" : ""}`}
                      title={`Move to ${s.label}`}
                    >
                      {s.label}
                    </button>
                  </form>
                );
              })}
            </div>
            <Progress value={lead.probability} />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="glass-soft p-3">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--faint)]">Source</p>
                <p className="mt-1 text-[12px]">{lead.source.toLowerCase().replaceAll("_", " ")}</p>
              </div>
              <div className="glass-soft p-3">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--faint)]">Service</p>
                <p className="mt-1 text-[12px]">{lead.serviceCategory ?? "Not categorised"}</p>
              </div>
            </div>
            {lead.description && (
              <p className="mt-3 rounded-lg bg-[var(--panel)] p-3 text-[12px] leading-relaxed text-[var(--muted)]">
                {lead.description}
              </p>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Activity" subtitle="Calls, emails and follow-ups on this lead" />
            {lead.activities.length === 0 ? (
              <Empty icon="clock" title="No activity logged" hint="Add a follow-up so this lead does not go cold." />
            ) : (
              <ul className="space-y-2">
                {lead.activities.map((a) => (
                  <li key={a.id} className="flex items-start gap-2.5 rounded-[10px] border border-[var(--border)] p-2.5">
                    <span className="mt-0.5 text-[var(--accent)]">
                      <Icon name={a.type === "CALL" ? "phone" : a.type === "EMAIL" ? "mail" : "clock"} size={12} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`text-[12px] ${a.completedAt ? "text-[var(--faint)] line-through" : "font-medium"}`}>
                        {a.subject}
                      </p>
                      <p className="text-[10px] text-[var(--faint)]">
                        {a.type.toLowerCase()} · due {fmtDateTime(a.dueAt)}
                      </p>
                    </div>
                    <form action={completeActivity}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className={`btn btn-ghost btn-sm ${a.completedAt ? "text-[var(--ok)]" : ""}`} type="submit" title="Toggle complete">
                        <Icon name="check" size={12} />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {lead.quotations.length > 0 && (
            <Panel>
              <PanelHead title="Quotations" />
              <ul className="divide-y divide-[var(--border)]">
                {lead.quotations.map((qt) => (
                  <li key={qt.id} className="flex items-center justify-between py-2 text-[12px]">
                    <Link href={`/app/quotations/${qt.id}`} className="numeric font-medium hover:text-[var(--accent)]">
                      {qt.number}
                    </Link>
                    <span className="flex items-center gap-2">
                      <Badge value={qt.status} />
                      <span className="numeric">{money(qt.totalCents, qt.currency)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Owner" />
            <form action={assignLead} className="space-y-2">
              <input type="hidden" name="id" value={lead.id} />
              <select name="ownerId" className="select" defaultValue={lead.ownerId ?? ""}>
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name} · {m.role.toLowerCase()}
                  </option>
                ))}
              </select>
              <button className="btn w-full btn-sm" type="submit">
                Update owner
              </button>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="Add follow-up" />
            <form action={createActivity} className="space-y-2.5">
              <input type="hidden" name="leadId" value={lead.id} />
              <Field label="Subject">
                <input name="subject" required className="input" placeholder="Send revised quote" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <SelectField
                  name="type"
                  label="Type"
                  options={[
                    { value: "CALL", label: "Call" },
                    { value: "EMAIL", label: "Email" },
                    { value: "MEETING", label: "Meeting" },
                    { value: "FOLLOW_UP", label: "Follow-up" },
                  ]}
                />
                <Field label="Due">
                  <input name="dueAt" type="datetime-local" className="input" />
                </Field>
              </div>
              <button className="btn w-full" type="submit">
                Schedule
              </button>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="Lost this deal?" />
            <form action={updateLeadStage} className="space-y-2">
              <input type="hidden" name="id" value={lead.id} />
              <input type="hidden" name="stage" value="LOST" />
              <input name="lostReason" className="input" placeholder="Reason (price, timing…)" />
              <button className="btn btn-danger w-full btn-sm" type="submit">
                Mark lost
              </button>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="Ask the assistant" icon="sparkles" />
            <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">
              Have the AI qualify this lead, suggest the next step or draft a first reply grounded in
              this workspace.
            </p>
            <Link href="/app/ai-assistant" className="btn mt-3 w-full btn-sm">
              Open assistant
            </Link>
          </Panel>
        </div>
      </div>
    </div>
  );
}
