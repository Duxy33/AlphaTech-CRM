"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { guard, guardActive } from "@/lib/guard";
import { text, date, currencyOr } from "@/lib/form";
import { memberUserId } from "@/lib/members";
import { logAudit, notify } from "@/lib/audit";
import { stageMeta } from "@/lib/catalog";
import { toCents } from "@/lib/money";
import { runAutomations } from "@/lib/automation";

export async function createCustomer(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const name = text(formData, "name", 120);
  if (!name) redirect("/app/customers?error=name");

  const customer = await prisma.customer.create({
    data: {
      businessId: tenant.business.id,
      name,
      company: text(formData, "company", 120) || null,
      email: text(formData, "email", 160).toLowerCase() || null,
      phone: text(formData, "phone", 40) || null,
      address: text(formData, "address", 240) || null,
      city: text(formData, "city", 80) || null,
      country: text(formData, "country", 60) || "ZW",
      tags: text(formData, "tags", 200) || null,
      notes: text(formData, "notes", 2000) || null,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "customer.created",
    entityType: "customer",
    entityId: customer.id,
    metadata: { name: customer.name },
  });

  revalidatePath("/app/customers");
  redirect(`/app/customers/${customer.id}`);
}

export async function updateCustomer(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const id = text(formData, "id", 40);
  const existing = await prisma.customer.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!existing) redirect("/app/customers");

  await prisma.customer.update({
    where: { id: existing.id },
    data: {
      name: text(formData, "name", 120) || existing.name,
      company: text(formData, "company", 120) || null,
      email: text(formData, "email", 160).toLowerCase() || null,
      phone: text(formData, "phone", 40) || null,
      address: text(formData, "address", 240) || null,
      city: text(formData, "city", 80) || null,
      tags: text(formData, "tags", 200) || null,
      notes: text(formData, "notes", 2000) || null,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "customer.updated",
    entityType: "customer",
    entityId: existing.id,
  });

  revalidatePath(`/app/customers/${existing.id}`);
}

export async function archiveCustomer(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const id = text(formData, "id", 40);
  const existing = await prisma.customer.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!existing) redirect("/app/customers");

  await prisma.customer.update({ where: { id: existing.id }, data: { isArchived: !existing.isArchived } });
  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: existing.isArchived ? "customer.restored" : "customer.archived",
    entityType: "customer",
    entityId: existing.id,
  });
  revalidatePath("/app/customers");
  revalidatePath(`/app/customers/${existing.id}`);
}

export async function createLead(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const name = text(formData, "name", 120);
  if (!name) redirect("/app/leads?error=name");

  const stage = text(formData, "stage", 20) || "NEW";
  const meta = stageMeta(stage);
  const currency = currencyOr(formData, "currency", tenant.business.baseCurrency);
  const customerId = text(formData, "customerId", 40) || null;

  let linkedCustomerId: string | null = null;
  if (customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, businessId: tenant.business.id },
    });
    linkedCustomerId = customer?.id ?? null;
  }

  const lead = await prisma.lead.create({
    data: {
      businessId: tenant.business.id,
      name,
      company: text(formData, "company", 120) || null,
      email: text(formData, "email", 160).toLowerCase() || null,
      phone: text(formData, "phone", 40) || null,
      source: text(formData, "source", 20) || "OTHER",
      serviceCategory: text(formData, "serviceCategory", 80) || null,
      description: text(formData, "description", 2000) || null,
      valueCents: toCents(formData.get("value")),
      currency,
      stage: meta.value,
      probability: meta.probability,
      ownerId: tenant.user.id,
      expectedCloseAt: date(formData, "expectedCloseAt"),
      customerId: linkedCustomerId,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "lead.created",
    entityType: "lead",
    entityId: lead.id,
    metadata: { valueCents: lead.valueCents, currency, stage: lead.stage },
  });

  await runAutomations({
    businessId: tenant.business.id,
    trigger: "LEAD_CREATED",
    entityType: "lead",
    entityId: lead.id,
    context: { stage: lead.stage, source: lead.source, valueCents: lead.valueCents },
  });

  revalidatePath("/app/leads");
  revalidatePath("/app/pipeline");
  revalidatePath("/app/dashboard");
  redirect(`/app/leads/${lead.id}`);
}

export async function updateLeadStage(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const id = text(formData, "id", 40);
  const stage = text(formData, "stage", 20);
  const meta = stageMeta(stage);

  const lead = await prisma.lead.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!lead) redirect("/app/pipeline");

  let customerId = lead.customerId;

  await prisma.$transaction(async (tx) => {
    // Winning a lead creates (or links) the customer record exactly once.
    if (stage === "WON" && !customerId) {
      const match = lead.email
        ? await tx.customer.findFirst({ where: { businessId: tenant.business.id, email: lead.email } })
        : null;
      if (match) {
        customerId = match.id;
      } else {
        const created = await tx.customer.create({
          data: {
            businessId: tenant.business.id,
            name: lead.name,
            company: lead.company,
            email: lead.email,
            phone: lead.phone,
          },
        });
        customerId = created.id;
      }
    }

    await tx.lead.update({
      where: { id: lead.id },
      data: {
        stage: meta.value,
        probability: meta.probability,
        customerId,
        lostReason: stage === "LOST" ? text(formData, "lostReason", 240) || lead.lostReason : null,
      },
    });

    await tx.auditLog.create({
      data: {
        businessId: tenant.business.id,
        userId: tenant.user.id,
        actorName: tenant.user.name,
        action: "lead.stage_changed",
        entityType: "lead",
        entityId: lead.id,
        metadata: JSON.stringify({ from: lead.stage, to: meta.value }),
      },
    });
  });

  if (stage === "WON") {
    await notify({
      businessId: tenant.business.id,
      title: `Deal won: ${lead.name}`,
      body: `${tenant.user.name} marked the deal as won. Create a quotation or job to deliver it.`,
      type: "SUCCESS",
      href: `/app/leads/${lead.id}`,
    });
  }

  await runAutomations({
    businessId: tenant.business.id,
    trigger: "STAGE_CHANGED",
    entityType: "lead",
    entityId: lead.id,
    context: { stage: meta.value, previousStage: lead.stage },
  });

  revalidatePath("/app/pipeline");
  revalidatePath("/app/leads");
  revalidatePath(`/app/leads/${lead.id}`);
  revalidatePath("/app/dashboard");
}

export async function assignLead(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const id = text(formData, "id", 40);
  const ownerId = text(formData, "ownerId", 40);

  const lead = await prisma.lead.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!lead) redirect("/app/leads");

  const membership = await prisma.membership.findFirst({
    where: { userId: ownerId, businessId: tenant.business.id, isActive: true },
  });

  await prisma.lead.update({
    where: { id: lead.id },
    data: { ownerId: membership?.userId ?? null },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "lead.assigned",
    entityType: "lead",
    entityId: lead.id,
    metadata: { ownerId: membership?.userId ?? null },
  });

  revalidatePath(`/app/leads/${lead.id}`);
  revalidatePath("/app/leads");
}

export async function convertLeadToCustomer(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const id = text(formData, "id", 40);
  const lead = await prisma.lead.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!lead) redirect("/app/leads");

  if (lead.customerId) redirect(`/app/customers/${lead.customerId}`);

  const customer = await prisma.customer.create({
    data: {
      businessId: tenant.business.id,
      name: lead.name,
      company: lead.company,
      email: lead.email,
      phone: lead.phone,
      notes: lead.description,
    },
  });

  await prisma.lead.update({ where: { id: lead.id }, data: { customerId: customer.id } });
  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "lead.converted",
    entityType: "customer",
    entityId: customer.id,
    metadata: { leadId: lead.id },
  });

  revalidatePath("/app/customers");
  redirect(`/app/customers/${customer.id}`);
}

export async function createActivity(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const subject = text(formData, "subject", 200);
  if (!subject) redirect("/app/leads");

  const leadId = text(formData, "leadId", 40) || null;
  const customerId = text(formData, "customerId", 40) || null;
  const jobId = text(formData, "jobId", 40) || null;

  if (leadId) {
    const lead = await prisma.lead.findFirst({ where: { id: leadId, businessId: tenant.business.id } });
    if (!lead) redirect("/app/leads");
  }
  if (customerId) {
    const customer = await prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.business.id } });
    if (!customer) redirect("/app/customers");
  }

  await prisma.activity.create({
    data: {
      businessId: tenant.business.id,
      type: text(formData, "type", 20) || "TASK",
      subject,
      notes: text(formData, "notes", 2000) || null,
      dueAt: date(formData, "dueAt"),
      leadId: leadId ?? undefined,
      customerId: customerId ?? undefined,
      jobId: jobId ?? undefined,
      assignedToId: (await memberUserId(tenant.business.id, text(formData, "assignedToId", 40))) ?? tenant.user.id,
    },
  });

  revalidatePath("/app/leads");
  revalidatePath("/app/customers");
  revalidatePath("/app/calendar");
  revalidatePath("/app/dashboard");
}

export async function completeActivity(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const id = text(formData, "id", 40);
  const activity = await prisma.activity.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!activity) redirect("/app/dashboard");

  await prisma.activity.update({
    where: { id: activity.id },
    data: { completedAt: activity.completedAt ? null : new Date() },
  });
  revalidatePath("/app/dashboard");
  revalidatePath("/app/calendar");
}

export async function sendMessage(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const conversationId = text(formData, "conversationId", 40);
  const body = text(formData, "body", 4000);
  if (!body) redirect("/app/inbox");

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, businessId: tenant.business.id },
  });
  if (!conversation) redirect("/app/inbox");

  await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId: conversation.id,
        direction: "OUTBOUND",
        body,
        authorName: tenant.user.name,
        authorUserId: tenant.user.id,
      },
    }),
    prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date(), status: "OPEN", unread: 0 },
    }),
    prisma.auditLog.create({
      data: {
        businessId: tenant.business.id,
        userId: tenant.user.id,
        actorName: tenant.user.name,
        action: "conversation.message_sent",
        entityType: "conversation",
        entityId: conversation.id,
      },
    }),
  ]);

  revalidatePath("/app/inbox");
}

export async function createConversation(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const subject = text(formData, "subject", 200);
  const body = text(formData, "body", 4000);
  if (!subject) redirect("/app/inbox");

  const customerId = text(formData, "customerId", 40) || null;
  if (customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, businessId: tenant.business.id },
    });
    if (!customer) redirect("/app/inbox");
  }

  const conversation = await prisma.conversation.create({
    data: {
      businessId: tenant.business.id,
      subject,
      channel: text(formData, "channel", 20) || "EMAIL",
      customerId,
      unread: 0,
      messages: body
        ? {
            create: {
              direction: "OUTBOUND",
              body,
              authorName: tenant.user.name,
              authorUserId: tenant.user.id,
            },
          }
        : undefined,
    },
  });

  revalidatePath("/app/inbox");
  redirect(`/app/inbox?c=${conversation.id}`);
}

export async function markConversationRead(conversationId: string) {
  const tenant = await guard("crm.view");
  await prisma.conversation.updateMany({
    where: { id: conversationId, businessId: tenant.business.id },
    data: { unread: 0 },
  });
  revalidatePath("/app/inbox");
}

export async function closeConversation(formData: FormData) {
  const tenant = await guardActive("crm.manage");
  const id = text(formData, "id", 40);
  const conversation = await prisma.conversation.findFirst({
    where: { id, businessId: tenant.business.id },
  });
  if (!conversation) redirect("/app/inbox");
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { status: conversation.status === "CLOSED" ? "OPEN" : "CLOSED" },
  });
  revalidatePath("/app/inbox");
}
