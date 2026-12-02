import Link from "next/link";
import { Logo } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-[var(--border)] p-10 lg:flex">
        <Link href="/">
          <Logo size={30} />
        </Link>
        <div className="max-w-md">
          <p className="eyebrow mb-4">AlphaTech Contractor CRM</p>
          <p className="display text-[38px] leading-[1.05]">
            The job, the quote and the money — <span className="italic" style={{ color: "var(--accent)" }}>in one place.</span>
          </p>
          <p className="mt-5 text-[13px] leading-relaxed text-[var(--muted)]">
            Multi-currency invoicing, mobile money payments, crew scheduling and a grounded AI
            assistant, scoped to your business alone.
          </p>
          <ul className="mt-7 space-y-2.5">
            {[
              "Enquiry → lead → quote → job → invoice → payment",
              "USD, ZiG, ZAR and more, with recorded rates",
              "Server-enforced roles and tenant isolation",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2 text-[12px] text-[var(--muted)]">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ background: "var(--accent)" }} />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[11px] text-[var(--faint)]">Harare, Zimbabwe · Built by AlphaTech</p>
      </aside>

      <main className="flex flex-col">
        <div className="flex items-center justify-between p-5 lg:justify-end">
          <Link href="/" className="lg:hidden">
            <Logo size={26} />
          </Link>
          <ThemeToggle compact />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-14">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
