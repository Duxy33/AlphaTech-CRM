import "server-only";

export type AiMessage = { role: "system" | "user" | "assistant"; content: string };

export type AiResult =
  | { ok: true; text: string; model: string }
  | { ok: false; configured: false; reason: string }
  | { ok: false; configured: true; reason: string };

export type AiMode = "chat" | "qualify" | "draft_quote" | "summary" | "overdue" | "report";

export const AI_MODES: readonly AiMode[] = ["chat", "qualify", "draft_quote", "summary", "overdue", "report"];

export function aiConfigured() {
  return Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 8);
}

/**
 * Server-only call to an OpenAI-compatible chat completions endpoint.
 * The API key never reaches the browser. When no key is configured the caller
 * must show the setup state instead of inventing an answer.
 */
export async function runAi(messages: AiMessage[], opts?: { maxTokens?: number; temperature?: number }): Promise<AiResult> {
  if (!aiConfigured()) {
    return {
      ok: false,
      configured: false,
      reason:
        "No AI provider key is configured. Set OPENAI_API_KEY on the server (Freebuff Account → Developer API) to enable the assistant.",
    };
  }

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://freebuff.com/api/v1/paid").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts?.temperature ?? 0.4,
        max_tokens: opts?.maxTokens ?? 900,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return {
        ok: false,
        configured: true,
        reason: `Provider responded ${res.status}. ${detail.slice(0, 240)}`,
      };
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return { ok: false, configured: true, reason: "Provider returned an empty response." };
    return { ok: true, text, model };
  } catch (error) {
    return {
      ok: false,
      configured: true,
      reason:
        error instanceof Error && error.name === "AbortError"
          ? "The AI provider timed out. Try a shorter request."
          : "Could not reach the AI provider. Check the server network and base URL.",
    };
  }
}

export const AI_SYSTEM_PROMPT = `You are the AlphaTech Contractor CRM assistant, working inside a contractor's business workspace.
Rules:
- Use only the workspace data supplied to you. If data is missing, say so plainly instead of inventing numbers.
- Never claim a payment was received, an invoice was issued, or a customer was contacted. You only draft and advise.
- Financial documents you draft are proposals requiring the user's explicit approval.
- Be concise and practical. Use short sections and bullet points. Amounts keep their currency codes.
- This business may operate in Zimbabwe; respect multi-currency realities (USD, ZiG, ZAR) and mobile money methods (EcoCash, OneMoney, InnBucks).`;
