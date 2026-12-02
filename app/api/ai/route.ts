import { NextResponse } from "next/server";
import { getTenant } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/rbac";
import { AI_MODES, AI_SYSTEM_PROMPT, aiConfigured, runAi, type AiMessage, type AiMode } from "@/lib/ai";
import { buildSnapshot, snapshotToText } from "@/lib/ai-context";
import { isSameOriginRequest } from "@/lib/http";

type Mode = AiMode;

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ ok: false, reason: "Cross-origin request rejected." }, { status: 403 });
  }
  const tenant = await getTenant();
  if (!tenant) return NextResponse.json({ ok: false, reason: "Not signed in." }, { status: 401 });
  if (!can(tenant.role, "ai.use")) {
    return NextResponse.json({ ok: false, reason: "Your role cannot use the assistant." }, { status: 403 });
  }
  if (!aiConfigured()) {
    return NextResponse.json({ ok: false, configured: false, reason: "No AI provider key is configured on this deployment." });
  }

  let body: { mode?: Mode; prompt?: string; leadId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, reason: "Invalid request." }, { status: 400 });
  }

  const mode: Mode = AI_MODES.includes(body.mode as Mode) ? (body.mode as Mode) : "chat";
  const prompt = (body.prompt ?? "").slice(0, 2000);
  const leadId = typeof body.leadId === "string" ? body.leadId.slice(0, 40) : undefined;
  const snapshot = await buildSnapshot(
    tenant.business.id,
    tenant.business.baseCurrency,
    tenant.business.name,
    tenant.business.industry
  );

  const context = `WORKSPACE DATA (authoritative, do not invent beyond it):\n${snapshotToText(snapshot)}`;
  const instructions: Record<Mode, string> = {
    chat: "Answer the user's question using the workspace data. Be practical and brief.",
    qualify:
      "Qualify the most relevant open lead. Give: fit (strong/possible/weak), reasoning from the data, risks, next best action, and a short first reply draft. Label the reply as a draft.",
    draft_quote:
      "Propose a quotation outline for the most relevant open opportunity: line items with descriptions and indicative quantities, assumptions to confirm on site, and exclusions. State that prices must be confirmed by the business.",
    summary:
      "Write a pipeline summary for the owner: total open value by stage, momentum, deals at risk, and three prioritised actions for this week.",
    overdue:
      "List overdue receivables with days overdue, and for each a short, polite follow-up message draft in the customer's likely tone. Include a recommended escalation order.",
    report:
      "Write a concise monthly management report: revenue position, pipeline health, delivery status, margin observations, and risks. Use headings and bullets. Flag anything missing rather than filling gaps with estimates.",
  };

  const lead =
    leadId || mode === "qualify"
      ? await prisma.lead.findFirst({
          where: { id: leadId, businessId: tenant.business.id },
          orderBy: { updatedAt: "desc" },
          include: { customer: true },
        })
      : null;

  const leadContext = lead
    ? `\nSELECTED LEAD:\n${JSON.stringify(
        {
          name: lead.name,
          company: lead.company,
          source: lead.source,
          stage: lead.stage,
          value: `${lead.currency} ${(lead.valueCents / 100).toFixed(2)}`,
          probability: lead.probability,
          service: lead.serviceCategory,
          notes: lead.description,
          expectedClose: lead.expectedCloseAt,
          existingCustomer: lead.customer?.name ?? null,
        },
        null,
        2
      )}`
    : "\nNo specific lead selected; use the most recent open opportunity in the snapshot.";

  const messages: AiMessage[] = [
    { role: "system", content: AI_SYSTEM_PROMPT },
    { role: "system", content: context },
    {
      role: "user",
      content: `${instructions[mode]}${mode === "chat" ? "" : leadContext}\n\n${
        prompt ? `Additional instruction from the user: ${prompt}` : ""
      }`.trim(),
    },
  ];

  const result = await runAi(messages, { maxTokens: mode === "report" ? 1200 : 900 });

  if (!result.ok) {
    return NextResponse.json({ ok: false, configured: result.configured, reason: result.reason });
  }

  return NextResponse.json({ ok: true, text: result.text, model: result.model });
}
