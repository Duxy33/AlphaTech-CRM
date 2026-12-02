import "server-only";
import { prisma } from "@/lib/db";

/**
 * Returns the user id only when it belongs to an active membership of this
 * business, so a crafted form value cannot attach a foreign tenant's user to a
 * job, task or activity.
 */
export async function memberUserId(businessId: string, userId: string): Promise<string | null> {
  if (!userId) return null;
  const membership = await prisma.membership.findFirst({
    where: { businessId, userId, isActive: true },
    select: { userId: true },
  });
  return membership?.userId ?? null;
}
