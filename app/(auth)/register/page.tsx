import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { registerAction } from "@/app/actions/auth";
import { INDUSTRIES } from "@/lib/catalog";
import { CURRENCIES } from "@/lib/money";

export const metadata: Metadata = { title: "Create your workspace" };

const errors: Record<string, string> = {
  missing: "Name, email and business name are required.",
  email: "That email address does not look right.",
  password: "Use at least 10 characters, including a letter and a number.",
  exists: "An account already exists for that email. Try signing in instead.",
  currency: "Choose one of the supported currencies.",
  industry: "Choose one of the supported industries.",
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <div>
      <p className="eyebrow mb-2">14-day trial · no card</p>
      <h1 className="display text-[32px]">Create your workspace</h1>
      <p className="mt-2 text-[13px] text-[var(--muted)]">
        One account, one business to start. You can add more workspaces later.
      </p>

      {params.error && (
        <div className="mt-5 flex items-start gap-2 rounded-[11px] border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] p-3">
          <Icon name="alert" size={14} className="mt-0.5 text-[var(--danger)]" />
          <p className="text-[12px]">{errors[params.error] ?? "Could not create the account."}</p>
        </div>
      )}

      <form action={registerAction} className="mt-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Your name</span>
            <input name="name" required autoComplete="name" className="input" placeholder="Tendai Moyo" maxLength={120} />
          </label>
          <label className="block">
            <span className="label">Phone (optional)</span>
            <input name="phone" className="input" placeholder="+263 77 …" maxLength={40} />
          </label>
        </div>
        <label className="block">
          <span className="label">Work email</span>
          <input name="email" type="email" required autoComplete="email" className="input" placeholder="you@business.co.zw" />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input
            name="password"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            className="input"
            placeholder="At least 10 characters"
          />
          <span className="mt-1 block text-[10.5px] text-[var(--faint)]">
            At least 10 characters, including a letter and a number.
          </span>
        </label>
        <div className="hairline my-1" />
        <label className="block">
          <span className="label">Business name</span>
          <input name="businessName" required className="input" placeholder="Hillside Builders" maxLength={120} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Industry</span>
            <select name="industry" className="select" defaultValue="construction">
              {INDUSTRIES.map((i) => (
                <option key={i.slug} value={i.slug}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Base currency</span>
            <select name="currency" className="select" defaultValue="USD">
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="label">Country</span>
          <select name="country" className="select" defaultValue="ZW">
            {[
              ["ZW", "Zimbabwe"],
              ["ZA", "South Africa"],
              ["BW", "Botswana"],
              ["ZM", "Zambia"],
              ["MW", "Malawi"],
              ["MZ", "Mozambique"],
              ["GB", "United Kingdom"],
              ["OTHER", "Other"],
            ].map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary btn-lg w-full">
          Create workspace
          <Icon name="arrow" size={15} />
        </button>
        <p className="text-center text-[10.5px] leading-relaxed text-[var(--faint)]">
          By creating a workspace you agree to use AlphaTech responsibly and to keep your own
          credentials secure.
        </p>
      </form>

      <p className="mt-4 text-center text-[12.5px] text-[var(--muted)]">
        Already have an account?{" "}
        <Link href="/login" className="text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
