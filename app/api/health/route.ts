import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Deployment health check. Public by design, but it exposes only liveness and
 * database reachability — never data, configuration or version details.
 */
export async function GET() {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "ok", database: "up", latencyMs: Date.now() - started },
      { headers: { "cache-control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", database: "down", latencyMs: Date.now() - started },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }
}
