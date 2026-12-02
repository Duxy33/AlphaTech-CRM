import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getTenant } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { isSameOriginRequest } from "@/lib/http";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ ok: false, reason: "Cross-origin request rejected." }, { status: 403 });
  }
  const tenant = await getTenant();
  if (tenant) {
    await prisma.notification.updateMany({
      where: { businessId: tenant.business.id, readAt: null },
      data: { readAt: new Date() },
    });
    revalidatePath("/app/dashboard");
  }
  redirect("/app/dashboard#alerts");
}
