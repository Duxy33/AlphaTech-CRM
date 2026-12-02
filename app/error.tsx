"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Icon, Logo } from "@/components/icons";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Surfaced in the server console / log aggregator, never rendered to users.
    console.error("Unhandled application error", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-6 text-center">
      <Logo size={34} />
      <p className="eyebrow mt-8 mb-3">Something went wrong</p>
      <h1 className="display text-[30px] leading-tight">That action could not be completed.</h1>
      <p className="mt-3 text-[13px] leading-relaxed text-[var(--muted)]">
        The request could not be completed. Your changes may or may not have been saved — if it
        keeps happening, the workspace owner can check the server log with the reference below.
      </p>
      {error.digest && (
        <code className="mt-3 rounded bg-[var(--panel)] px-2 py-1 text-[11px] text-[var(--faint)]">
          Reference: {error.digest}
        </code>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button type="button" onClick={reset} className="btn btn-primary">
          <Icon name="refresh" size={14} />
          Try again
        </button>
        <Link href="/app/dashboard" className="btn">
          Dashboard
        </Link>
      </div>
    </div>
  );
}
