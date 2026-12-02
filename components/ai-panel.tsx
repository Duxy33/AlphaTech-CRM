"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";

type Mode = "chat" | "qualify" | "draft_quote" | "summary" | "overdue" | "report";

const quickActions: { mode: Mode; label: string; hint: string }[] = [
  { mode: "summary", label: "Summarise my pipeline", hint: "Open value, momentum, deals at risk" },
  { mode: "qualify", label: "Qualify a lead", hint: "Fit, risk and a first reply draft" },
  { mode: "draft_quote", label: "Draft a quotation", hint: "Line items and assumptions to confirm" },
  { mode: "overdue", label: "Chase overdue money", hint: "Polite follow-ups, escalation order" },
  { mode: "report", label: "Management report", hint: "Monthly written update" },
];

export function AiPanel({
  configured,
  leads,
}: {
  configured: boolean;
  leads: { id: string; name: string; stage: string }[];
}) {
  const [mode, setMode] = useState<Mode>("summary");
  const [prompt, setPrompt] = useState("");
  const [leadId, setLeadId] = useState(leads[0]?.id ?? "");
  const [output, setOutput] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(false);

  async function ask(nextMode: Mode = mode) {
    if (!configured) return;
    setLoading(true);
    setError("");
    setOutput("");
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: nextMode, prompt, leadId: nextMode === "qualify" ? leadId : undefined }),
      });
      const data = (await res.json()) as { ok: boolean; text?: string; reason?: string; model?: string };
      if (!data.ok) setError(data.reason ?? "The assistant could not answer.");
      else {
        setOutput(data.text ?? "");
        setMode(nextMode);
      }
    } catch {
      setError("Could not reach the assistant endpoint.");
    } finally {
      setLoading(false);
    }
  }

  if (!configured) {
    return (
      <div className="glass p-5">
        <div className="flex items-center gap-2">
          <span className="chip chip-warn text-[10px]">Not configured</span>
          <p className="text-[12.5px] font-medium">The assistant needs a provider key</p>
        </div>
        <p className="mt-2 max-w-2xl text-[12px] leading-relaxed text-[var(--muted)]">
          AlphaTech reads the key from the server environment only (<code>OPENAI_API_KEY</code>). Until
          one is set, the assistant stays disabled rather than returning invented answers. Your
          workspace data is not sent anywhere while it is unconfigured.
        </p>
        <pre className="mt-3 overflow-x-auto rounded-[10px] border border-[var(--border)] bg-[var(--panel-solid)] p-3 text-[11px] leading-relaxed text-[var(--muted)]">
{`# .env (server only)
OPENAI_API_KEY=your-key
OPENAI_BASE_URL=https://freebuff.com/api/v1/paid
OPENAI_MODEL=gpt-4o-mini`}
        </pre>
        <p className="mt-2 text-[10.5px] text-[var(--faint)]">
          Create a key in Freebuff: Account → Developer API. Never put it in client code.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 xl:grid-cols-[1fr_1.2fr]">
      <div className="space-y-3">
        <div className="glass p-4">
          <p className="eyebrow mb-2.5">Quick actions</p>
          <div className="space-y-1.5">
            {quickActions.map((a) => (
              <button
                key={a.mode}
                onClick={() => {
                  setMode(a.mode);
                  void ask(a.mode);
                }}
                disabled={loading}
                className="flex w-full items-start gap-2.5 rounded-[10px] border border-[var(--border)] p-2.5 text-left transition hover:border-[var(--border-strong)] disabled:opacity-50"
              >
                <Icon name="sparkles" size={13} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                <span>
                  <span className="block text-[12px] font-medium">{a.label}</span>
                  <span className="mt-0.5 block text-[10.5px] text-[var(--faint)]">{a.hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="glass p-4">
          <p className="eyebrow mb-2">Ask your own question</p>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="textarea"
            rows={3}
            placeholder="Which three jobs are most at risk of slipping, and why?"
          />
          <label className="mt-2 block">
            <span className="label">Lead for qualification</span>
            <select value={leadId} onChange={(e) => setLeadId(e.target.value)} className="select">
              {leads.length === 0 && <option value="">No leads yet</option>}
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} · {l.stage.toLowerCase()}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => void ask("chat")} disabled={loading} className="btn btn-primary mt-2.5 w-full">
            <Icon name="arrow" size={13} /> {loading ? "Thinking…" : "Ask the assistant"}
          </button>
          <p className="mt-2 text-[10px] leading-relaxed text-[var(--faint)]">
            Only an aggregated snapshot of this workspace is sent. Keys stay server-side. The
            assistant drafts; it cannot issue documents, take payments or message customers.
          </p>
        </div>
      </div>

      <div className="glass flex min-h-[380px] flex-col p-5">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[12px] font-medium">
            {quickActions.find((q) => q.mode === mode)?.label ?? "Assistant"}
          </p>
          {output && (
            <button
              onClick={() => navigator.clipboard?.writeText(output)}
              className="btn btn-ghost btn-sm no-print"
              type="button"
            >
              Copy
            </button>
          )}
        </div>

        {loading && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-[var(--faint)]">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
            <p className="text-[11.5px]">Reading your workspace snapshot…</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-[10px] border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-medium" style={{ color: "var(--danger)" }}>
              <Icon name="alert" size={13} /> Provider error
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--muted)]">{error}</p>
          </div>
        )}

        {!loading && !error && !output && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <Icon name="sparkles" size={20} className="mb-2 text-[var(--faint)]" />
            <p className="text-[12px] text-[var(--muted)]">Choose a quick action or ask a question.</p>
            <p className="mt-1 max-w-xs text-[10.5px] text-[var(--faint)]">
              Answers are grounded in your pipeline, invoices and jobs.
            </p>
          </div>
        )}

        {!loading && output && (
          <div className="scroll-thin flex-1 overflow-y-auto">
            <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed">{output}</p>
            <p className="mt-4 border-t border-[var(--border)] pt-2.5 text-[10px] text-[var(--faint)]">
              Draft output. Verify amounts and commitments before sending anything to a customer.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
