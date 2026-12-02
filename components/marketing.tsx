import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, Logo, type IconName } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { INDUSTRIES, PLANS } from "@/lib/catalog";
import { money } from "@/lib/money";

const navLinks = [
  { href: "/features", label: "Features" },
  { href: "/solutions", label: "Solutions" },
  { href: "/industries", label: "Industries" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
];

export function MarketingNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_78%,transparent)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2" aria-label="AlphaTech home">
          <Logo />
        </Link>
        <nav className="ml-2 hidden items-center gap-1 lg:flex">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-lg px-3 py-2 text-[13px] text-[var(--muted)] transition hover:bg-[var(--panel)] hover:text-[var(--text)]"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle compact />
          <div className="hidden sm:block">
            <Link href="/login" className="btn btn-ghost btn-sm">
              Sign in
            </Link>
          </div>
          <Link href="/register" className="btn btn-primary btn-sm">
            Start free
          </Link>
        </div>
      </div>
      <div className="border-t border-[var(--border)] lg:hidden">
        <div className="mx-auto flex max-w-[1180px] gap-1 overflow-x-auto px-4 py-2">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="shrink-0 rounded-lg px-3 py-1.5 text-[12px] text-[var(--muted)]"
            >
              {l.label}
            </Link>
          ))}
        </div>
      </div>
    </header>
  );
}

const footerGroups = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/solutions", label: "Solutions" },
      { href: "/industries", label: "Industries" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About AlphaTech" },
      { href: "/contact", label: "Contact" },
      { href: "/docs", label: "Documentation" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/login", label: "Sign in" },
      { href: "/register", label: "Create account" },
      { href: "/app/dashboard", label: "Open workspace" },
    ],
  },
];

export function MarketingFooter() {
  return (
    <footer className="mt-24 border-t border-[var(--border)]">
      <div className="mx-auto grid max-w-[1180px] gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[12.5px] leading-relaxed text-[var(--muted)]">
            A contractor business platform from AlphaTech: leads, jobs, quotations, multi-currency
            invoicing and payment tracking in one workspace.
          </p>
          <p className="mt-5 text-[11px] text-[var(--faint)]">Harare, Zimbabwe · Serving Southern Africa and beyond</p>
        </div>
        {footerGroups.map((g) => (
          <div key={g.title}>
            <p className="eyebrow mb-3">{g.title}</p>
            <ul className="space-y-2">
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-[12.5px] text-[var(--muted)] hover:text-[var(--text)]">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-[var(--border)]">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-2 px-5 py-5 text-[11px] text-[var(--faint)] sm:px-8">
          <p>© {new Date().getFullYear()} AlphaTech. All rights reserved.</p>
          <p>AlphaTech Contractor CRM · Built for real jobs, real money, real teams.</p>
        </div>
      </div>
    </footer>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  body,
  align = "left",
  action,
}: {
  eyebrow?: string;
  title: string;
  body?: string;
  align?: "left" | "center";
  action?: ReactNode;
}) {
  return (
    <div
      className={`mb-9 flex flex-wrap items-end justify-between gap-4 ${
        align === "center" ? "flex-col items-center text-center" : ""
      }`}
    >
      <div className={align === "center" ? "max-w-2xl" : "max-w-2xl"}>
        {eyebrow && <p className="eyebrow mb-2.5">{eyebrow}</p>}
        <h2 className="section-title">{title}</h2>
        {body && <p className="mt-3 text-[14px] leading-relaxed text-[var(--muted)]">{body}</p>}
      </div>
      {action}
    </div>
  );
}

export function FeatureCard({
  icon,
  title,
  body,
  tag,
}: {
  icon: IconName;
  title: string;
  body: string;
  tag?: string;
}) {
  return (
    <div className="glass glass-hover feature-card p-5">
      <div className="relative flex items-start justify-between">
        <span
          className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border"
          style={{
            borderColor: "color-mix(in srgb, var(--accent) 26%, transparent)",
            background: "color-mix(in srgb, var(--accent) 11%, transparent)",
            color: "var(--accent)",
          }}
        >
          <Icon name={icon} size={16} />
        </span>
        {tag && <span className="chip chip-accent">{tag}</span>}
      </div>
      <h3 className="relative mt-4 text-[14.5px] font-medium tracking-[-0.01em]">{title}</h3>
      <p className="relative mt-1.5 text-[12.5px] leading-relaxed text-[var(--muted)]">{body}</p>
    </div>
  );
}

export function PricingCards({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`grid gap-4 ${compact ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
      {PLANS.map((plan) => {
        const popular = "popular" in plan && plan.popular;
        return (
          <div
            key={plan.id}
            className="glass glass-hover relative flex flex-col p-5"
            style={popular ? { borderColor: "color-mix(in srgb, var(--accent) 45%, transparent)" } : undefined}
          >
            {popular && (
              <span className="chip chip-accent absolute -top-2.5 left-5 text-[10px]">Most chosen</span>
            )}
            <p className="text-[13px] font-medium">{plan.name}</p>
            <p className="mt-1 text-[11px] text-[var(--faint)]">{plan.tagline}</p>
            <p className="mt-4 flex items-baseline gap-1">
              <span className="numeric text-[27px] font-medium tracking-[-0.02em]">
                {plan.priceCents === 0 ? "Talk to us" : money(plan.priceCents, plan.currency)}
              </span>
              {plan.priceCents > 0 && <span className="text-[11px] text-[var(--faint)]">/ month</span>}
            </p>
            <p className="mt-1 text-[11px] text-[var(--faint)]">
              {plan.seats} seats included · billed monthly in USD
            </p>
            <ul className="mt-4 flex-1 space-y-2 border-t border-[var(--border)] pt-4">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2 text-[12px] text-[var(--muted)]">
                  <Icon name="check" size={13} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link
              href={plan.id === "ENTERPRISE" ? "/contact" : "/register"}
              className={`btn mt-5 ${popular ? "btn-primary" : ""}`}
            >
              {plan.id === "ENTERPRISE" ? "Request a walkthrough" : "Start 14-day trial"}
            </Link>
          </div>
        );
      })}
    </div>
  );
}

export function IndustryChips() {
  return (
    <div className="flex flex-wrap gap-2">
      {INDUSTRIES.map((i) => (
        <Link key={i.slug} href={`/industries#${i.slug}`} className="chip glass-hover px-3 py-1.5 text-[12px]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: i.accent }} />
          {i.name}
        </Link>
      ))}
    </div>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {items.map((item) => (
        <details key={item.q} className="glass group px-5 py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13.5px] font-medium">
            {item.q}
            <Icon name="chevron" size={15} className="shrink-0 rotate-90 text-[var(--faint)] transition group-open:-rotate-90" />
          </summary>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-[var(--muted)]">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

/** Static, clearly-labelled illustration of the workspace — not live data. */
export function DashboardPreview() {
  const stages = [
    { name: "New", count: 4, width: "22%" },
    { name: "Qualified", count: 7, width: "38%" },
    { name: "Proposal", count: 5, width: "58%" },
    { name: "Negotiation", count: 3, width: "74%" },
    { name: "Won", count: 9, width: "95%" },
  ];
  return (
    <div className="glass overflow-hidden p-0" role="img" aria-label="Illustrative preview of the AlphaTech workspace dashboard">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--accent)" }} />
          <span className="text-[11px] font-medium">AlphaTech workspace</span>
          <span className="chip text-[9.5px]">Product preview</span>
        </div>
        <div className="flex gap-1">
          <span className="h-1.5 w-8 rounded-full bg-[var(--border-strong)]" />
          <span className="h-1.5 w-4 rounded-full bg-[var(--border)]" />
        </div>
      </div>
      <div className="grid grid-cols-[132px_1fr]">
        <aside className="hidden border-r border-[var(--border)] p-3 sm:block">
          <p className="eyebrow mb-2 px-1">Hillside Builders</p>
          {[
            ["home", "Overview", true],
            ["funnel", "Pipeline", false],
            ["users", "Customers", false],
            ["briefcase", "Jobs", false],
            ["file", "Quotations", false],
            ["receipt", "Invoices", false],
            ["sparkles", "Assistant", false],
          ].map(([icon, label, active]) => (
            <div
              key={String(label)}
              className="mb-0.5 flex items-center gap-2 rounded-md px-2 py-1.5 text-[10.5px]"
              style={
                active
                  ? { background: "color-mix(in srgb, var(--accent) 13%, transparent)", color: "var(--text)" }
                  : { color: "var(--faint)" }
              }
            >
              <Icon name={icon as IconName} size={11} />
              {label}
            </div>
          ))}
        </aside>
        <div className="p-3.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Won this month", "$24.8k"],
              ["Open pipeline", "$186k"],
              ["Jobs active", "12"],
              ["Overdue", "$3.2k"],
            ].map(([label, value], i) => (
              <div key={String(label)} className="glass-soft p-2.5">
                <p className="text-[8.5px] uppercase tracking-[0.09em] text-[var(--faint)]">{label}</p>
                <p
                  className="numeric mt-1 text-[14px] font-medium"
                  style={{ color: i === 3 ? "var(--danger)" : i === 0 ? "var(--accent)" : "var(--text)" }}
                >
                  {value}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-[1.35fr_1fr]">
            <div className="glass-soft p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[10px] font-medium">Revenue collected</p>
                <span className="text-[9px] text-[var(--faint)]">12 months</span>
              </div>
              <svg viewBox="0 0 240 70" className="h-[70px] w-full" aria-hidden="true">
                <defs>
                  <linearGradient id="mkt-fill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#E0B15F" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#E0B15F" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M0,58 C30,50 40,44 62,46 C88,48 96,30 120,32 C146,34 152,18 178,20 C204,22 214,8 240,10 L240,70 L0,70 Z" fill="url(#mkt-fill)" />
                <path d="M0,58 C30,50 40,44 62,46 C88,48 96,30 120,32 C146,34 152,18 178,20 C204,22 214,8 240,10" fill="none" stroke="#E0B15F" strokeWidth="1.8" />
              </svg>
            </div>
            <div className="glass-soft p-3">
              <p className="mb-2 text-[10px] font-medium">Pipeline by stage</p>
              {stages.map((s) => (
                <div key={s.name} className="mb-1.5">
                  <div className="flex justify-between text-[8.5px] text-[var(--faint)]">
                    <span>{s.name}</span>
                    <span>{s.count}</span>
                  </div>
                  <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-[var(--border)]">
                    <div className="h-full rounded-full" style={{ width: s.width, background: "var(--accent)", opacity: 0.75 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
