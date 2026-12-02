import Link from "next/link";
import { Icon, Logo } from "@/components/icons";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-6 text-center">
      <Logo size={34} />
      <p className="eyebrow mt-8 mb-3">404 · Not found</p>
      <h1 className="display text-[30px] leading-tight">
        This page is not part of your workspace.
      </h1>
      <p className="mt-3 text-[13px] leading-relaxed text-[var(--muted)]">
        The address may be mistyped, the record may have been removed, or it belongs to a
        different business. AlphaTech never reveals records across workspaces.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Link href="/app/dashboard" className="btn btn-primary">
          Go to dashboard
          <Icon name="arrow" size={14} />
        </Link>
        <Link href="/" className="btn">
          Public site
        </Link>
      </div>
    </div>
  );
}
