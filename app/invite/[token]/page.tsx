import Link from "next/link";
import { Logo } from "@/components/icons";
import { Field } from "@/components/ui";
import { prisma } from "@/lib/db";
import { acceptInvite } from "@/app/actions/settings";
import { roleLabel } from "@/lib/rbac";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Accept invitation" };

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const { error } = await searchParams;

  const invitation = await prisma.invitation.findUnique({ where: { token } });
  const business = invitation ? await prisma.business.findUnique({ where: { id: invitation.businessId } }) : null;
  const invalid = !invitation || invitation.acceptedAt || invitation.expiresAt < new Date() || !business?.isActive;

  const errors: Record<string, string> = {
    invalid: "This invitation is no longer valid.",
    exists: "An account already exists for this email. Ask the owner to add your existing account instead.",
    name: "Enter your full name.",
    password: "Use at least 10 characters with a letter and a number.",
    business: "That workspace is not available.",
    seats: "This workspace has no free seats. Ask the owner to free one or upgrade the plan.",
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-[460px] flex-col justify-center px-5 py-14">
      <Link href="/"><Logo size={30} /></Link>

      {invalid ? (
        <div className="glass mt-8 p-6">
          <p className="eyebrow mb-2">Invitation</p>
          <h1 className="display text-[28px]">This invite has expired</h1>
          <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--muted)]">
            Invitation links are single-use and expire after seven days. Ask the workspace owner to
            send a new invitation from Settings → Team access.
          </p>
          <Link href="/login" className="btn mt-4 w-full">Go to sign in</Link>
        </div>
      ) : (
        <div className="mt-8">
          <p className="eyebrow mb-2">You have been invited</p>
          <h1 className="display text-[28px]">Join {business?.name}</h1>
          <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--muted)]">
            You are joining as <strong className="text-[var(--text)]">{roleLabel(invitation!.role)}</strong> using{" "}
            <strong className="text-[var(--text)]">{invitation!.email}</strong>. This invitation expires{" "}
            {fmtDate(invitation!.expiresAt)}.
          </p>

          {error && (
            <p className="mt-4 rounded-[11px] border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] p-3 text-[12px]">
              {errors[error] ?? "Could not accept the invitation."}
            </p>
          )}

          <form action={acceptInvite} className="glass mt-5 space-y-3 p-5">
            <input type="hidden" name="token" value={token} />
            <Field label="Your full name">
              <input name="name" required className="input" placeholder="Rudo Chikafu" />
            </Field>
            <Field label="Email">
              <input value={invitation!.email} readOnly className="input opacity-70" />
            </Field>
            <Field label="Choose a password" hint="At least 10 characters, with a letter and a number">
              <input name="password" type="password" required minLength={10} autoComplete="new-password" className="input" />
            </Field>
            <button className="btn btn-primary w-full" type="submit">Join workspace</button>
          </form>
        </div>
      )}
    </div>
  );
}
