"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { guardActive } from "@/lib/guard";
import { text, date, oneOf, currencyOr } from "@/lib/form";
import { memberUserId } from "@/lib/members";
import { logAudit, notify } from "@/lib/audit";
import { toCents } from "@/lib/money";
import { runAutomations } from "@/lib/automation";

const JOB_STATUSES = ["SCHEDULED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;
const JOB_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;
const PROJECT_STATUSES = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;
const EMPLOYEE_STATUSES = ["ACTIVE", "ON_LEAVE", "INACTIVE"] as const;

export async function createJob(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const title = text(formData, "title", 160);
  if (!title) redirect("/app/jobs?error=title");

  const customerId = text(formData, "customerId", 40) || null;
  if (customerId) {
    const customer = await prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.business.id } });
    if (!customer) redirect("/app/jobs?error=customer");
  }
  const projectId = text(formData, "projectId", 40) || null;
  if (projectId) {
    const project = await prisma.project.findFirst({ where: { id: projectId, businessId: tenant.business.id } });
    if (!project) redirect("/app/jobs?error=project");
  }

  const job = await prisma.job.create({
    data: {
      businessId: tenant.business.id,
      title,
      description: text(formData, "description", 2000) || null,
      customerId,
      projectId,
      status: oneOf(text(formData, "status", 20), JOB_STATUSES, "SCHEDULED"),
      priority: oneOf(text(formData, "priority", 20), JOB_PRIORITIES, "NORMAL"),
      scheduledStart: date(formData, "scheduledStart"),
      scheduledEnd: date(formData, "scheduledEnd"),
      address: text(formData, "address", 240) || null,
      managerId: (await memberUserId(tenant.business.id, text(formData, "managerId", 40))) ?? tenant.user.id,
      contractValueCents: toCents(formData.get("contractValue")),
      currency: currencyOr(formData, "currency", tenant.business.baseCurrency),
      progress: 0,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "job.created",
    entityType: "job",
    entityId: job.id,
    metadata: { contractValueCents: job.contractValueCents, currency: job.currency },
  });

  revalidatePath("/app/jobs");
  revalidatePath("/app/calendar");
  revalidatePath("/app/dashboard");
  redirect(`/app/jobs/${job.id}`);
}

export async function updateJob(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const id = text(formData, "id", 40);
  const job = await prisma.job.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!job) redirect("/app/jobs");

  const status = oneOf(text(formData, "status", 20), JOB_STATUSES, job.status as (typeof JOB_STATUSES)[number]);
  const progressRaw = Number.parseInt(String(formData.get("progress") ?? ""), 10);
  const progress = Number.isFinite(progressRaw) ? Math.max(0, Math.min(100, progressRaw)) : job.progress;

  await prisma.job.update({
    where: { id: job.id },
    data: {
      status,
      progress: status === "COMPLETED" ? 100 : progress,
      completedAt: status === "COMPLETED" ? job.completedAt ?? new Date() : null,
      priority: oneOf(text(formData, "priority", 20), JOB_PRIORITIES, job.priority as (typeof JOB_PRIORITIES)[number]),
      scheduledStart: date(formData, "scheduledStart") ?? job.scheduledStart,
      scheduledEnd: date(formData, "scheduledEnd") ?? job.scheduledEnd,
      description: text(formData, "description", 2000) || job.description,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "job.updated",
    entityType: "job",
    entityId: job.id,
    metadata: { status, progress },
  });

  if (status === "COMPLETED" && job.status !== "COMPLETED") {
    await notify({
      businessId: tenant.business.id,
      title: `Job completed: ${job.title}`,
      body: "Consider requesting a customer review and issuing the final invoice.",
      type: "SUCCESS",
      href: `/app/reviews`,
    });
    await runAutomations({
      businessId: tenant.business.id,
      trigger: "JOB_COMPLETED",
      entityType: "job",
      entityId: job.id,
      context: { status },
    });
  }

  revalidatePath("/app/jobs");
  revalidatePath(`/app/jobs/${job.id}`);
  revalidatePath("/app/dashboard");
}

export async function createProject(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const name = text(formData, "name", 160);
  if (!name) redirect("/app/projects?error=name");

  const customerId = text(formData, "customerId", 40) || null;
  if (customerId) {
    const customer = await prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.business.id } });
    if (!customer) redirect("/app/projects?error=customer");
  }

  const project = await prisma.project.create({
    data: {
      businessId: tenant.business.id,
      name,
      description: text(formData, "description", 2000) || null,
      customerId,
      status: oneOf(text(formData, "status", 20), PROJECT_STATUSES, "PLANNING"),
      startDate: date(formData, "startDate"),
      endDate: date(formData, "endDate"),
      budgetCents: toCents(formData.get("budget")),
      currency: currencyOr(formData, "currency", tenant.business.baseCurrency),
      managerId: tenant.user.id,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "project.created",
    entityType: "project",
    entityId: project.id,
  });

  revalidatePath("/app/projects");
  redirect("/app/projects");
}

export async function updateProjectStatus(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const id = text(formData, "id", 40);
  const status = text(formData, "status", 20);
  const project = await prisma.project.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!project) redirect("/app/projects");
  await prisma.project.update({
    where: { id: project.id },
    data: { status: oneOf(status, PROJECT_STATUSES, project.status as (typeof PROJECT_STATUSES)[number]) },
  });
  revalidatePath("/app/projects");
}

export async function createTask(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const title = text(formData, "title", 200);
  if (!title) redirect("/app/jobs");

  const jobId = text(formData, "jobId", 40) || null;
  const projectId = text(formData, "projectId", 40) || null;

  if (jobId) {
    const job = await prisma.job.findFirst({ where: { id: jobId, businessId: tenant.business.id } });
    if (!job) redirect("/app/jobs");
  }
  if (projectId) {
    const project = await prisma.project.findFirst({ where: { id: projectId, businessId: tenant.business.id } });
    if (!project) redirect("/app/projects");
  }

  await prisma.task.create({
    data: {
      businessId: tenant.business.id,
      title,
      jobId,
      projectId,
      priority: text(formData, "priority", 20) || "NORMAL",
      dueAt: date(formData, "dueAt"),
      assignedToId: (await memberUserId(tenant.business.id, text(formData, "assignedToId", 40))) ?? tenant.user.id,
    },
  });

  revalidatePath("/app/jobs");
  revalidatePath("/app/projects");
}

export async function toggleTask(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const id = text(formData, "id", 40);
  const task = await prisma.task.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!task) redirect("/app/jobs");
  await prisma.task.update({
    where: { id: task.id },
    data: { status: task.status === "DONE" ? "TODO" : "DONE" },
  });
  revalidatePath("/app/jobs");
  revalidatePath(`/app/jobs/${task.jobId ?? ""}`);
  revalidatePath("/app/projects");
}

export async function createEmployee(formData: FormData) {
  const tenant = await guardActive("team.manage");
  const name = text(formData, "name", 120);
  const jobTitle = text(formData, "jobTitle", 120);
  if (!name || !jobTitle) redirect("/app/employees?error=missing");

  const teamId = text(formData, "teamId", 40) || null;
  if (teamId) {
    const team = await prisma.team.findFirst({ where: { id: teamId, businessId: tenant.business.id } });
    if (!team) redirect("/app/employees?error=team");
  }

  const employee = await prisma.employee.create({
    data: {
      businessId: tenant.business.id,
      name,
      email: text(formData, "email", 160).toLowerCase() || null,
      phone: text(formData, "phone", 40) || null,
      jobTitle,
      department: text(formData, "department", 80) || null,
      role: text(formData, "role", 30) || "TECHNICIAN",
      hourlyRateCents: toCents(formData.get("hourlyRate")),
      currency: text(formData, "currency", 8) || tenant.business.baseCurrency,
      status: "ACTIVE",
      hireDate: date(formData, "hireDate"),
      teamId,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "employee.created",
    entityType: "employee",
    entityId: employee.id,
  });

  revalidatePath("/app/employees");
}

export async function updateEmployeeStatus(formData: FormData) {
  const tenant = await guardActive("team.manage");
  const id = text(formData, "id", 40);
  const status = text(formData, "status", 20);
  const employee = await prisma.employee.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!employee) redirect("/app/employees");
  await prisma.employee.update({
    where: { id: employee.id },
    data: { status: oneOf(status, EMPLOYEE_STATUSES, employee.status as (typeof EMPLOYEE_STATUSES)[number]) },
  });
  revalidatePath("/app/employees");
}

export async function createTeam(formData: FormData) {
  const tenant = await guardActive("team.manage");
  const name = text(formData, "name", 80);
  if (!name) redirect("/app/employees?error=team");

  await prisma.team.create({
    data: {
      businessId: tenant.business.id,
      name,
      color: text(formData, "color", 20) || "#7FB2F0",
    },
  });
  revalidatePath("/app/employees");
}
