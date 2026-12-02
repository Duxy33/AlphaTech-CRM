"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { guardActive } from "@/lib/guard";
import { text, oneOf } from "@/lib/form";
import { logAudit, notify } from "@/lib/audit";
import { runAutomations } from "@/lib/automation";

const AUTOMATION_TRIGGERS = [
  "LEAD_CREATED",
  "QUOTE_ACCEPTED",
  "INVOICE_OVERDUE",
  "JOB_COMPLETED",
  "PAYMENT_RECEIVED",
  "STAGE_CHANGED",
] as const;
const AUTOMATION_ACTIONS = ["CREATE_TASK", "NOTIFY", "SEND_EMAIL", "ASSIGN_OWNER", "UPDATE_STAGE"] as const;
export async function createAutomation(formData: FormData) {
  const tenant = await guardActive("automation.manage");
  const name = text(formData, "name", 120);
  if (!name) redirect("/app/automations?error=name");

  const action = oneOf(text(formData, "action", 30), AUTOMATION_ACTIONS, "NOTIFY");
  const config: Record<string, string> = {};
  const title = text(formData, "configTitle", 160);
  if (title) config.title = title;
  const body = text(formData, "configBody", 500);
  if (body) config.body = body;
  const stage = text(formData, "configStage", 20);
  if (stage) config.stage = stage;
  const dueInDays = text(formData, "configDueInDays", 5);
  if (dueInDays) config.dueInDays = dueInDays;
  config.href = "/app/leads";

  await prisma.automation.create({
    data: {
      businessId: tenant.business.id,
      name,
      description: text(formData, "description", 300) || null,
      trigger: oneOf(text(formData, "trigger", 40), AUTOMATION_TRIGGERS, "LEAD_CREATED"),
      conditionField: text(formData, "conditionField", 40) || null,
      conditionValue: text(formData, "conditionValue", 80) || null,
      action,
      actionConfig: JSON.stringify(config),
      isActive: true,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "automation.created",
    entityType: "automation",
    metadata: { name, action },
  });

  revalidatePath("/app/automations");
  redirect("/app/automations?created=1");
}

export async function toggleAutomation(formData: FormData) {
  const tenant = await guardActive("automation.manage");
  const id = text(formData, "id", 40);
  const automation = await prisma.automation.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!automation) redirect("/app/automations");

  await prisma.automation.update({ where: { id: automation.id }, data: { isActive: !automation.isActive } });
  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: automation.isActive ? "automation.paused" : "automation.enabled",
    entityType: "automation",
    entityId: automation.id,
  });
  revalidatePath("/app/automations");
}

export async function runAutomationTest(formData: FormData) {
  const tenant = await guardActive("automation.manage");
  const id = text(formData, "id", 40);
  const automation = await prisma.automation.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!automation) redirect("/app/automations");

  const latestLead = await prisma.lead.findFirst({
    where: { businessId: tenant.business.id },
    orderBy: { updatedAt: "desc" },
  });

  const results = await runAutomations({
    businessId: tenant.business.id,
    trigger: automation.trigger,
    entityType: "automation_test",
    entityId: latestLead?.id ?? null,
    context: {
      stage: latestLead?.stage ?? "NEW",
      source: latestLead?.source ?? "OTHER",
      status: "COMPLETED",
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "automation.tested",
    entityType: "automation",
    entityId: automation.id,
    metadata: { results },
  });

  revalidatePath("/app/automations");
}

export async function deleteAutomation(formData: FormData) {
  const tenant = await guardActive("automation.manage");
  const id = text(formData, "id", 40);
  const automation = await prisma.automation.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!automation) redirect("/app/automations");
  await prisma.automation.delete({ where: { id: automation.id } });
  revalidatePath("/app/automations");
}

export async function createReview(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const rating = Math.max(1, Math.min(5, Number.parseInt(text(formData, "rating", 2), 10) || 5));
  const customerId = text(formData, "customerId", 40) || null;
  if (customerId) {
    const customer = await prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.business.id } });
    if (!customer) redirect("/app/reviews?error=customer");
  }
  const jobId = text(formData, "jobId", 40) || null;
  if (jobId) {
    const job = await prisma.job.findFirst({ where: { id: jobId, businessId: tenant.business.id } });
    if (!job) redirect("/app/reviews?error=job");
  }

  await prisma.review.create({
    data: {
      businessId: tenant.business.id,
      customerId,
      jobId,
      rating,
      title: text(formData, "title", 120) || null,
      comment: text(formData, "comment", 2000) || null,
      source: "MANUAL",
      status: "PENDING",
      isDemo: false,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "review.recorded",
    entityType: "review",
    metadata: { rating, jobId },
  });

  revalidatePath("/app/reviews");
}

export async function setReviewStatus(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const id = text(formData, "id", 40);
  const status = text(formData, "status", 20);
  if (!["PENDING", "PUBLISHED", "HIDDEN"].includes(status)) redirect("/app/reviews");

  const review = await prisma.review.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!review) redirect("/app/reviews");

  await prisma.review.update({ where: { id: review.id }, data: { status } });
  revalidatePath("/app/reviews");
}

export async function requestReview(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const jobId = text(formData, "jobId", 40);
  const job = await prisma.job.findFirst({
    where: { id: jobId, businessId: tenant.business.id },
    include: { customer: true },
  });
  if (!job) redirect("/app/reviews?error=job");

  await prisma.activity.create({
    data: {
      businessId: tenant.business.id,
      type: "FOLLOW_UP",
      subject: `Request a review from ${job.customer?.name ?? "the customer"}`,
      notes: `Job completed: ${job.title}. Ask for a rating and a short comment, then record it in Reviews.`,
      dueAt: new Date(Date.now() + 2 * 86_400_000),
      jobId: job.id,
      customerId: job.customerId,
    },
  });

  await notify({
    businessId: tenant.business.id,
    title: "Review request scheduled",
    body: `A follow-up task was created for ${job.title}.`,
    type: "TASK",
    href: "/app/reviews",
  });

  revalidatePath("/app/reviews");
  revalidatePath("/app/calendar");
}
