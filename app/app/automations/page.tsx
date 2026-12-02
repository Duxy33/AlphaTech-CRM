import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createAutomation, deleteAutomation, runAutomationTest, toggleAutomation } from "@/app/actions/growth";
import { LEAD_STAGES } from "@/lib/catalog";
import { fmtDateTime, relative } from "@/lib/format";

export const metadata = { title: "Automations" };

const TRIGGERS = [
  { value: "LEAD_CREATED", label: "Lead created" },
  { value: "QUOTE_ACCEPTED", label: "Quotation accepted" },
  { value: "INVOICE_OVERDUE", label: "Invoice overdue" },
  { value: "JOB_COMPLETED", label: "Job completed" },
  { value: "PAYMENT_RECEIVED", label: "Payment received" },
  { value: "STAGE_CHANGED", label: "Lead stage changed" },
];

const ACTIONS = [
  { value: "CREATE_TASK", label: "Create a task" },
  { value: "NOTIFY", label: "Notify the workspace" },
  { value: "SEND_EMAIL", label: "Queue an email draft for review" },
  { value: "UPDATE_STAGE", label: "Move the lead stage" },
];

const templates = [
  {
    name: "Welcome every new enquiry",
    trigger: "LEAD_CREATED",
    action: "CREATE_TASK",
    description: "A task to call within 24 hours.",
  },
  {
    name: "Payment received acknowledgement",
    trigger: "PAYMENT_RECEIVED",
    action: "NOTIFY",
    description: "Tell the workspace a payment was confirmed.",
  },
  {
    name: "Quote accepted — schedule the job",
    trigger: "QUOTE_ACCEPTED",
    action: "NOTIFY",
    description: "Prompt the team to book the work in.",
  },
];

export default async function AutomationsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string }>;
}) {
  const tenant = await guard("automation.manage");
  const params = await searchParams;

  const [automations, executions] = await Promise.all([
    prisma.automation.findMany({
      where: { businessId: tenant.business.id },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { executions: true } } },
    }),
    prisma.automationExecution.findMany({
      where: { automation: { businessId: tenant.business.id } },
      include: { automation: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
  ]);

  const active = automations.filter((a) => a.isActive).length;

  return (
    <div>
      <PageHeader
        eyebrow="Growth"
        title="Automations"
        subtitle="Internal tasks and alerts triggered by business events. No automation sends an external message or moves money."
        actions={<a href="#new" className="btn btn-primary btn-sm"><Icon name="plus" size={13} /> New automation</a>}
      />

      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <Panel className="py-3.5">
          <p className="eyebrow">Configured</p>
          <p className="numeric mt-1.5 text-[20px] font-medium">{automations.length}</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Active</p>
          <p className="numeric mt-1.5 text-[20px] font-medium" style={{ color: "var(--ok)" }}>{active}</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Runs logged</p>
          <p className="numeric mt-1.5 text-[20px] font-medium">{automations.reduce((s, a) => s + a._count.executions, 0)}</p>
        </Panel>
      </div>

      {params.created && (
        <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--ok)_35%,transparent)] bg-[color-mix(in_srgb,var(--ok)_8%,transparent)] p-2.5 text-[11.5px] text-[var(--ok)]">
          Automation created and activated.
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-3">
          <Panel>
            <PanelHead title="Your automations" subtitle="Toggle, test or remove" />
            {automations.length === 0 ? (
              <Empty icon="zap" title="No automations" hint="Start from a template on the right, or build one from scratch." />
            ) : (
              <div className="space-y-2">
                {automations.map((a) => (
                  <div key={a.id} className="rounded-[12px] border border-[var(--border)] p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-[12.5px] font-medium">{a.name}</p>
                          <span className={`chip text-[9px] ${a.isActive ? "chip-ok" : ""}`}>
                            {a.isActive ? "active" : "paused"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10.5px] text-[var(--faint)]">
                          When <strong className="text-[var(--muted)]">{a.trigger.toLowerCase().replaceAll("_", " ")}</strong> →{" "}
                          {a.action.toLowerCase().replaceAll("_", " ")}
                        </p>
                        {a.description && <p className="mt-1 text-[11px] text-[var(--muted)]">{a.description}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <form action={runAutomationTest}>
                          <input type="hidden" name="id" value={a.id} />
                          <button className="btn btn-ghost btn-sm" type="submit" title="Run now">
                            <Icon name="refresh" size={12} />
                          </button>
                        </form>
                        <form action={toggleAutomation}>
                          <input type="hidden" name="id" value={a.id} />
                          <button className="btn btn-sm" type="submit">
                            {a.isActive ? "Pause" : "Enable"}
                          </button>
                        </form>
                        <form action={deleteAutomation}>
                          <input type="hidden" name="id" value={a.id} />
                          <button className="btn btn-ghost btn-sm text-[var(--danger)]" type="submit" title="Delete">
                            <Icon name="trash" size={12} />
                          </button>
                        </form>
                      </div>
                    </div>
                    <p className="mt-2 text-[9.5px] text-[var(--faint)]">
                      {a.runCount} runs · {a._count.executions} logged · last {a.lastRunAt ? relative(a.lastRunAt) : "never"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Execution log" subtitle="Most recent runs across all automations" />
            {executions.length === 0 ? (
              <Empty icon="clock" title="Nothing has run yet" hint="Test an automation to see the engine work." />
            ) : (
              <Table head={["Automation", "Status", "Message", "When"]}>
                {executions.map((e) => (
                  <tr key={e.id}>
                    <td className="text-[11.5px] font-medium">{e.automation.name}</td>
                    <td><Badge value={e.status} /></td>
                    <td className="text-[11px] text-[var(--muted)]">{e.message}</td>
                    <td className="text-[10px] text-[var(--faint)]">{fmtDateTime(e.createdAt)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel className="scroll-mt-20">
            <div id="new" />
            <PanelHead title="Build an automation" icon="zap" />
            {params.error === "name" && (
              <p className="mb-3 text-[11.5px] text-[var(--danger)]">Give the automation a name.</p>
            )}
            <form action={createAutomation} className="space-y-2.5">
              <Field label="Name">
                <input name="name" required className="input" placeholder="Chase overdue invoices" />
              </Field>
              <Field label="Description">
                <input name="description" className="input" placeholder="What should this do?" />
              </Field>
              <div className="grid grid-cols-1 gap-2.5">
                <SelectField name="trigger" label="Trigger" options={TRIGGERS} />
                <SelectField name="action" label="Action" options={ACTIONS} />
              </div>
              <Field label="Action title" hint="Used for the task or notification">
                <input name="configTitle" className="input" placeholder="Call the customer back" />
              </Field>
              <Field label="Action detail">
                <textarea name="configBody" className="textarea" rows={2} placeholder="Message shown in the workspace alert" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Due in (days)" hint="Tasks only">
                  <input name="configDueInDays" className="input" inputMode="numeric" defaultValue="1" />
                </Field>
                <SelectField
                  name="configStage"
                  label="Move to stage"
                  defaultValue="QUALIFIED"
                  options={LEAD_STAGES.map((s) => ({ value: s.value, label: s.label }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Condition field" hint="Optional">
                  <input name="conditionField" className="input" placeholder="stage" />
                </Field>
                <Field label="Condition value">
                  <input name="conditionValue" className="input" placeholder="QUALIFIED" />
                </Field>
              </div>
              <button className="btn btn-primary w-full" type="submit">
                Create automation
              </button>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="Templates" subtitle="Copy a pattern into a new automation" />
            <ul className="space-y-2">
              {templates.map((t) => (
                <li key={t.name} className="rounded-lg border border-[var(--border)] p-2.5">
                  <p className="text-[11.5px] font-medium">{t.name}</p>
                  <p className="mt-0.5 text-[10px] text-[var(--faint)]">
                    {t.trigger.toLowerCase().replaceAll("_", " ")} → {t.action.toLowerCase().replaceAll("_", " ")}
                  </p>
                  <p className="mt-1 text-[10.5px] text-[var(--muted)]">{t.description}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
