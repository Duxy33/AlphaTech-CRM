import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { loginAction } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Sign in" };

const errors: Record<string, string> = {
  invalid: "That email and password combination did not work.",
  missing: "Enter your email and password.",
  locked: "Too many failed attempts. Wait 15 minutes before trying again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const next = params.next?.startsWith("/") && !params.next.startsWith("//") ? params.next : "";

  return (
    <div>
      <p className="eyebrow mb-2">Welcome back</p>
      <h1 className="display text-[32px]">Sign in to your workspace</h1>
      <p className="mt-2 text-[13px] text-[var(--muted)]">
        Use your AlphaTech account. You can switch businesses after signing in.
      </p>

      {params.error && (
        <div className="mt-5 flex items-start gap-2 rounded-[11px] border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] p-3">
          <Icon name="alert" size={14} className="mt-0.5 text-[var(--danger)]" />
          <p className="text-[12px]">{errors[params.error] ?? "Sign-in failed. Try again."}</p>
        </div>
      )}

      <form action={loginAction} className="mt-6 space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        <label className="block">
          <span className="label">Email</span>
          <input name="email" type="email" autoComplete="email" required className="input" placeholder="you@business.co.zw" />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input name="password" type="password" autoComplete="current-password" required className="input" placeholder="••••••••" />
        </label>
        <button type="submit" className="btn btn-primary btn-lg w-full">
          Sign in
          <Icon name="arrow" size={15} />
        </button>
      </form>

      <p className="mt-4 text-center text-[12.5px] text-[var(--muted)]">
        New to AlphaTech?{" "}
        <Link href="/register" className="text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-4">
          Create a workspace
        </Link>
      </p>

      <div className="glass mt-7 p-4">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--faint)]">Demo accounts</p>
          <span className="chip chip-accent text-[9.5px]">Seeded data</span>
        </div>
        <div className="mt-2.5 space-y-2 text-[11.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--muted)]">Business owner</span>
            <code className="rounded bg-[var(--panel)] px-1.5 py-0.5 text-[10.5px]">owner@alphatech.co.zw</code>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--muted)]">Super Admin</span>
            <code className="rounded bg-[var(--panel)] px-1.5 py-0.5 text-[10.5px]">admin@alphatech.co.zw</code>
          </div>
          <p className="pt-1 text-[10.5px] text-[var(--faint)]">
            Demo accounts exist only in locally seeded data.
          </p>
        </div>
      </div>
    </div>
  );
}
