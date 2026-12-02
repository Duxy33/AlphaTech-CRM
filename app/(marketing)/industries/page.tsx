import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PageIntro } from "@/components/marketing-sections";
import { INDUSTRIES } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Industries",
  description:
    "AlphaTech Contractor CRM for construction, plumbing, electrical, roofing, painting, HVAC, cleaning, landscaping, property maintenance and renovation businesses.",
};

export default function IndustriesPage() {
  return (
    <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8">
      <PageIntro
        eyebrow="Industries"
        title="One platform, configured for your trade"
        body="Industry profiles change the language of the product: service categories, quotation templates, typical tax rate and reporting emphasis. Your data model, permissions and ledger stay the same."
        action={
          <Link href="/register" className="btn btn-primary">
            Start free trial
          </Link>
        }
      />

      <div className="mb-10 grid gap-3 sm:grid-cols-3">
        {[
          ["12", "industry profiles ready to select"],
          ["7+", "currencies supported per workspace"],
          ["8", "business roles with server-enforced permissions"],
        ].map(([n, label]) => (
          <div key={label} className="glass p-4">
            <p className="numeric text-[26px] font-medium" style={{ color: "var(--accent)" }}>
              {n}
            </p>
            <p className="mt-1 text-[11.5px] text-[var(--muted)]">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        {INDUSTRIES.map((industry) => (
          <section key={industry.slug} id={industry.slug} className="glass glass-hover scroll-mt-24 p-5">
            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full" style={{ background: industry.accent }} />
              <h2 className="text-[14.5px] font-medium">{industry.name}</h2>
            </div>
            <p className="mt-1.5 text-[12px] text-[var(--muted)]">{industry.tagline}</p>
            <p className="mt-4 text-[10px] uppercase tracking-[0.1em] text-[var(--faint)]">
              Example service categories
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {industry.categories.map((c) => (
                <span key={c} className="chip text-[10.5px]">
                  {c}
                </span>
              ))}
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-[11px] text-[var(--faint)]">
              <Icon name="settings" size={11} />
              Categories are editable per workspace
            </p>
          </section>
        ))}
      </div>

      <section className="glass mt-12 p-6 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 className="text-[18px] font-medium">Adding a new industry</h2>
            <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-[var(--muted)]">
              Industry profiles are configuration, not separate applications. Adding one means
              defining its service categories, default tax behaviour and suggested quotation
              template. Every tenant still uses the same pipeline, job, invoicing and payment
              engine — so a new trade never forks the codebase.
            </p>
            <p className="mt-3 max-w-xl text-[12.5px] leading-relaxed text-[var(--muted)]">
              AlphaTech Super Admin manages the available industry list centrally, while individual
              businesses choose and customise theirs.
            </p>
          </div>
          <div className="glass-soft p-4">
            <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--faint)]">What a profile controls</p>
            <ul className="mt-2 space-y-1.5 text-[12px] text-[var(--muted)]">
              {[
                "Service categories used on leads and quotes",
                "Default tax rate suggestion",
                "Industry-specific dashboard emphasis",
                "Suggested quotation template and terms",
                "Onboarding checklist wording",
              ].map((x) => (
                <li key={x} className="flex gap-2">
                  <Icon name="check" size={12} className="mt-0.5 text-[var(--accent)]" />
                  {x}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
