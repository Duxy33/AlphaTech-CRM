import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/icons";
import { createBusinessAction } from "@/app/actions/auth";
import { getCurrentUser, getTenant } from "@/lib/auth";
import { INDUSTRIES } from "@/lib/catalog";
import { CURRENCIES } from "@/lib/money";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const tenant = await getTenant();
  if (tenant) redirect("/app/dashboard");
  const params = await searchParams;

  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center px-5 py-14">
      <Logo size={30} />
      <p className="eyebrow mt-8 mb-2">One more step</p>
      <h1 className="display text-[32px]">Create your business workspace</h1>
      <p className="mt-2 text-[13px] text-[var(--muted)]">
        Hi {user.name.split(" ")[0]} — you are signed in but not yet a member of a business. Create
        one to start working, or ask an owner to invite you.
      </p>

      {params.error && (
        <p className="mt-4 rounded-[11px] border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] p-3 text-[12px]">
          {params.error === "currency" ? "Choose a supported currency." : "A business name is required."}
        </p>
      )}

      <form action={createBusinessAction} className="glass mt-6 space-y-4 p-5">
        <label className="block">
          <span className="label">Business name</span>
          <input name="businessName" required className="input" placeholder="Hillside Builders" />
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
                  {c.code}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="btn btn-primary w-full" type="submit">
          Create workspace
        </button>
      </form>

      <p className="mt-4 text-center text-[12px] text-[var(--muted)]">
        <Link href="/" className="hover:text-[var(--text)]">
          Back to site
        </Link>
      </p>
    </div>
  );
}
