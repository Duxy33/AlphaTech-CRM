import "server-only";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/audit";

type RunInput = {
  businessId: string;
  trigger: string;
  entityType: string;
  entityId?: string | null;
  context?: Record<string, string | number | null>;
};

/**
 * Executes active automations matching a trigger for one business.
 * Automations only create internal records (tasks/notifications) or annotate
 * data — they never send external messages or move money on their own.
 */
export async function runAutomations({ businessId, trigger, entityType, entityId, context = {} }: RunInput) {
  const automations = await prisma.automation.findMany({
    where: { businessId, trigger, isActive: true },
  });

  const results: { automation: string; status: string; message: string }[] = [];

  for (const automation of automations) {
    try {
      if (
        automation.conditionField &&
        automation.conditionValue &&
        String(context[automation.conditionField] ?? "") !== automation.conditionValue
      ) {
        await prisma.automationExecution.create({
          data: {
            automationId: automation.id,
            status: "SKIPPED",
            message: `Condition not met: ${automation.conditionField} = ${context[automation.conditionField] ?? "—"}`,
            entityType,
            entityId: entityId ?? null,
          },
        });
        results.push({ automation: automation.name, status: "SKIPPED", message: "Condition not met" });
        continue;
      }

      const config = automation.actionConfig ? (JSON.parse(automation.actionConfig) as Record<string, string>) : {};
      let message = "";

      switch (automation.action) {
        case "CREATE_TASK": {
          await prisma.task.create({
            data: {
              businessId,
              title: config.title || `${automation.name} follow-up`,
              description: config.description || null,
              priority: config.priority || "NORMAL",
              dueAt: new Date(Date.now() + Number(config.dueInDays ?? 1) * 86_400_000),
            },
          });
          message = "Task created";
          break;
        }
        case "NOTIFY": {
          await notify({
            businessId,
            title: config.title || automation.name,
            body: config.body || `Triggered by ${trigger}`,
            type: "TASK",
            href: config.href || null,
          });
          message = "Notification sent to workspace";
          break;
        }
        case "UPDATE_STAGE": {
          if (entityType === "lead" && entityId && config.stage) {
            await prisma.lead.update({ where: { id: entityId }, data: { stage: config.stage } });
            message = `Lead moved to ${config.stage}`;
          } else {
            message = "Stage update skipped (no lead context)";
          }
          break;
        }
        case "ASSIGN_OWNER": {
          if (entityType === "lead" && entityId && config.ownerId) {
            await prisma.lead.update({ where: { id: entityId }, data: { ownerId: config.ownerId } });
            message = "Owner assigned";
          } else {
            message = "Assignment skipped (no owner configured)";
          }
          break;
        }
        case "SEND_EMAIL": {
          // Deliberate: outbound communication is queued for human review.
          await notify({
            businessId,
            title: `Draft email ready: ${automation.name}`,
            body: "An automation prepared an outbound email. Review it before sending from the inbox.",
            type: "WARNING",
            href: "/app/inbox",
          });
          message = "Email draft queued for human approval";
          break;
        }
        default:
          message = `Unsupported action ${automation.action}`;
      }

      await prisma.automationExecution.create({
        data: { automationId: automation.id, status: "SUCCESS", message, entityType, entityId: entityId ?? null },
      });
      await prisma.automation.update({
        where: { id: automation.id },
        data: { lastRunAt: new Date(), runCount: { increment: 1 } },
      });
      results.push({ automation: automation.name, status: "SUCCESS", message });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      await prisma.automationExecution.create({
        data: { automationId: automation.id, status: "FAILED", message, entityType, entityId: entityId ?? null },
      });
      results.push({ automation: automation.name, status: "FAILED", message });
    }
  }

  return results;
}
