import "server-only";
import { prisma } from "@/lib/db";

export async function logAudit(input: {
  businessId?: string | null;
  userId?: string | null;
  actorName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}) {
  await prisma.auditLog.create({
    data: {
      businessId: input.businessId ?? null,
      userId: input.userId ?? null,
      actorName: input.actorName ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      ip: input.ip ?? null,
    },
  });
}

export async function notify(input: {
  businessId: string;
  userId?: string | null;
  title: string;
  body?: string | null;
  type?: string;
  href?: string | null;
}) {
  await prisma.notification.create({
    data: {
      businessId: input.businessId,
      userId: input.userId ?? null,
      title: input.title,
      body: input.body ?? null,
      type: input.type ?? "INFO",
      href: input.href ?? null,
    },
  });
}
