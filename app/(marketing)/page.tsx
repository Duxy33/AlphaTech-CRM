import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import {
  DashboardPreview,
  Faq,
  FeatureCard,
  IndustryChips,
  PricingCards,
  SectionHeader,
} from "@/components/marketing";

const lifecycle = [
  { n: "01", label: "Enquiry", note: "Website, phone, referral or walk-in captured as a lead." },
  { n: "02", label: "Qualify", note: "Score, categorise and assign before you spend a site visit." },
  { n: "03", label: "Quote", note: "Line-item quotation with your terms and tax rate." },
  { n: "04", label: "Schedule", note: "Approved work becomes a job on the crew calendar." },
  { n: "05", label: "Invoice", note: "Invoice in the agreed currency, part-payments tracked." },
  { n: "06", label: "Get paid", note: "Cash, EcoCash, OneMoney, InnBucks, bank or card." },
];

const features: { icon: IconName; title: string; body: string; tag?: string }[] = [
  {
    icon: "funnel",
    title: "Visual pipeline",
    body: "Seven-stage board with deal value, probability and weighted forecast. Move a lead and the dashboard updates.",
  },
  {
    icon: "briefcase",
    title: "Jobs that carry the money",
    body: "Every job links its customer, quotation, invoices, expenses and progress — so profitability is one click away.",
  },
  {
    icon: "receipt",
    title: "Multi-currency invoicing",
    body: "Invoice in USD, ZiG, ZAR, BWP and more. Partial payments, balances and aging handled per currency.",
  },
  {
    icon: "wallet",
    title: "Zimbabwe-ready payments",
    body: "Record EcoCash, OneMoney, InnBucks, cash, card and bank transfers with references and confirmation status.",
  },
  {
    icon: "calendar",
    title: "Scheduling built for crews",
    body: "Month calendar of jobs and follow-ups, with priority, status and assigned manager on each card.",
  },
  {
    icon: "box",
    title: "Inventory & suppliers",
    body: "Track materials to reorder level, raise purchase orders and keep job costs honest.",
  },
  {
    icon: "zap",
    title: "Automations that stay internal",
    body: "Trigger tasks and alerts on new leads, accepted quotes or overdue invoices — never blind external messages.",
  },
  {
    icon: "sparkles",
    title: "AI business assistant",
    body: "Qualify leads, draft responses and read a written management report grounded in your own workspace data.",
  },
];

const faqs = [
  {
    q: "Is this a CRM or a full business system?",
    a: "Both. Pipeline and customers sit next to jobs, projects, quotations, invoicing, payments, expenses, inventory, employees and reporting. The point is that you stop re-typing the same job into four different tools.",
  },
  {
    q: "How does multi-currency work?",
    a: "Each quotation, invoice and payment carries its own currency. Reports that combine currencies use an exchange rate you record — the rate used is stored on the record, so nothing is silently blended.",
  },
  {
    q: "Does AlphaTech process payments for me?",
    a: "No. Payments are recorded manually by an authorised user, or by a payment-provider adapter you configure. A payment is never marked received without confirmation or an explicit manual entry.",
  },
  {
    q: "Can I run more than one business?",
    a: "Yes. One AlphaTech account can belong to several workspaces with different industries, currencies and teams. Switching workspace changes every query, and data is never shared between them.",
  },
  {
    q: "What does the AI assistant actually do?",
    a: "It reads a snapshot of your own pipeline, overdue invoices and jobs, then drafts summaries, responses, quotation suggestions and reports. It cannot issue an invoice, take a payment or contact a customer on its own.",
  },
  {
    q: "Do you support industries other than construction?",
    a: "Twelve industry profiles ship today — plumbing, electrical, roofing, painting, HVAC, cleaning, landscaping, property maintenance, renovation and more — and each workspace can rename its service categories and quotation templates.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* ---------------------------------------------------------------- hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-[1180px] items-center gap-12 px-5 pt-14 pb-16 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
          <div>
            <div className="chip chip-accent mb-5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              Contractor business platform · by AlphaTech
            </div>
            <h1 className="hero-title">
              Run the whole job,
              <br />
              <span className="italic" style={{ color: "var(--accent)" }}>
                from enquiry to paid.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-[14.5px] leading-relaxed text-[var(--muted)]">
              AlphaTech Contractor CRM joins your leads, pipeline, site work, quotations and
              multi-currency money into one workspace — with an assistant that reads your business
              instead of guessing.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Link href="/register" className="btn btn-primary btn-lg">
                Start 14-day trial
                <Icon name="arrow" size={16} />
              </Link>
              <Link href="/login" className="btn btn-lg">
                Open the demo workspace
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-[var(--faint)]">
              <span className="flex items-center gap-1.5">
                <Icon name="check" size={12} /> No card required
              </span>
              <span className="flex items-center gap-1.5">
                <Icon name="check" size={12} /> USD · ZiG · ZAR · BWP
              </span>
              <span className="flex items-center gap-1.5">
                <Icon name="check" size={12} /> Data isolated per business
              </span>
            </div>
          </div>
          <div className="relative">
            <div
              aria-hidden
              className="absolute -inset-6 -z-10 rounded-[32px] opacity-70 blur-2xl"
              style={{ background: "radial-gradient(closest-side, var(--glow-1), transparent)" }}
            />
            <DashboardPreview />
            <div className="mt-3 flex items-center justify-between text-[10.5px] text-[var(--faint)]">
              <span>Illustrative preview · real workspace contains your data</span>
              <span>Desktop, tablet &amp; mobile</span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ lifecycle */}
      <section className="border-y border-[var(--border)] bg-[color-mix(in_srgb,var(--panel)_35%,transparent)]">
        <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8">
          <p className="eyebrow mb-6">One connected lifecycle</p>
          <div className="grid gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
            {lifecycle.map((s) => (
              <div key={s.n} className="relative">
                <div className="mb-2 flex items-center gap-2">
                  <span className="numeric text-[10px] text-[var(--accent)]">{s.n}</span>
                  <span className="h-px flex-1 bg-[var(--border)]" />
                </div>
                <p className="text-[12.5px] font-medium">{s.label}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--faint)]">{s.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------------- features */}
      <section className="mx-auto max-w-[1180px] px-5 py-20 sm:px-8">
        <SectionHeader
          eyebrow="The workspace"
          title="Everything a contractor actually touches"
          body="No bolt-on modules pretending to talk to each other. A lead becomes a quote, a quote becomes a job, a job becomes an invoice, and the invoice knows what the job cost."
          action={
            <Link href="/features" className="btn">
              All features
              <Icon name="arrow" size={14} />
            </Link>
          }
        />
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <FeatureCard key={f.title} {...f} />
          ))}
        </div>
      </section>

      {/* ----------------------------------------------------------- zimbabwe */}
      <section className="mx-auto max-w-[1180px] px-5 pb-20 sm:px-8">
        <div className="glass overflow-hidden p-0">
          <div className="grid lg:grid-cols-[1.1fr_1fr]">
            <div className="p-7 sm:p-10">
              <p className="eyebrow mb-3">Built for how Zimbabwe pays</p>
              <h2 className="section-title">Money that behaves like money here.</h2>
              <p className="mt-3 max-w-lg text-[13.5px] leading-relaxed text-[var(--muted)]">
                Quotations in the currency you quoted, invoices in the currency you billed, and a
                payment record for every rail your customer actually uses. When a report mixes
                currencies, AlphaTech shows the rate it used.
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <div className="glass-soft p-4">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--faint)]">Currencies</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {["USD", "ZiG", "ZAR", "BWP", "GBP", "EUR", "AED"].map((c) => (
                      <span key={c} className="chip text-[11px]">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="glass-soft p-4">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--faint)]">Payment methods</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {["EcoCash", "OneMoney", "InnBucks", "Cash", "Bank", "Card"].map((m) => (
                      <span key={m} className="chip text-[11px]">
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-5 flex items-start gap-2 text-[11.5px] leading-relaxed text-[var(--faint)]">
                <Icon name="shield" size={14} className="mt-0.5 shrink-0 text-[var(--ok)]" />
                <span>
                  Partial payments, customer balances, outstanding invoices and audit trails are
                  first-class — including who recorded each payment and when.
                </span>
              </div>
            </div>
            <div className="relative border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--accent)_4%,transparent)] p-7 sm:p-10 lg:border-t-0 lg:border-l">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--faint)]">Invoice</p>
                  <p className="numeric mt-1 text-[13px]">INV-2026-0114</p>
                </div>
                <span className="chip chip-warn">Part paid</span>
              </div>
              <div className="mt-5 space-y-2.5">
                {[
                  ["Site clearance — 12 hrs", "USD 480.00"],
                  ["Concrete footings", "USD 1,240.00"],
                  ["Blockwork, ground floor", "USD 2,180.00"],
                ].map(([d, a]) => (
                  <div key={d} className="flex items-center justify-between border-b border-[var(--border)] pb-2 text-[12px]">
                    <span className="text-[var(--muted)]">{d}</span>
                    <span className="numeric">{a}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-1.5 text-[12px]">
                <div className="flex justify-between text-[var(--muted)]">
                  <span>Subtotal</span>
                  <span className="numeric">USD 3,900.00</span>
                </div>
                <div className="flex justify-between text-[var(--muted)]">
                  <span>VAT 15%</span>
                  <span className="numeric">USD 585.00</span>
                </div>
                <div className="flex justify-between font-medium">
                  <span>Total</span>
                  <span className="numeric">USD 4,485.00</span>
                </div>
                <div className="flex justify-between text-[var(--ok)]">
                  <span>EcoCash · 40% deposit</span>
                  <span className="numeric">− USD 1,794.00</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-[var(--border-strong)] pt-2 text-[13px] font-medium">
                  <span>Balance due</span>
                  <span className="numeric" style={{ color: "var(--accent)" }}>
                    USD 2,691.00
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ AI */}
      <section className="mx-auto max-w-[1180px] px-5 pb-20 sm:px-8">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
          <div className="glass p-7 sm:p-9">
            <p className="eyebrow mb-3">Priority: intelligence in the workflow</p>
            <h2 className="section-title">An assistant with your ledger open, not a chatbot.</h2>
            <p className="mt-3 text-[13px] leading-relaxed text-[var(--muted)]">
              The AlphaTech assistant works from a snapshot of your pipeline, overdue invoices and
              active jobs. It drafts, summarises and flags — you remain the one who approves.
            </p>
            <div className="mt-6 rounded-[13px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--panel-solid)_60%,transparent)] p-4">
              <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--faint)]">Guardrails</p>
              <ul className="mt-2 space-y-1.5 text-[12px] text-[var(--muted)]">
                <li className="flex gap-2">
                  <Icon name="check" size={13} className="mt-0.5 text-[var(--ok)]" /> Never issues an invoice or records a payment
                </li>
                <li className="flex gap-2">
                  <Icon name="check" size={13} className="mt-0.5 text-[var(--ok)]" /> Never messages a customer without approval
                </li>
                <li className="flex gap-2">
                  <Icon name="check" size={13} className="mt-0.5 text-[var(--ok)]" /> Provider key held on the server only
                </li>
              </ul>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["Leads", "Qualify", "Score and categorise an enquiry, then suggest the first reply."],
              ["Quotes", "Draft", "Turn a site description into a line-item draft for your review."],
              ["Jobs", "Analyse", "Spot stalled jobs and slipping margins before month end."],
              ["Reports", "Summarise", "A written management update from real workspace numbers."],
            ].map(([tag, verb, body]) => (
              <div key={tag} className="glass glass-hover flex flex-col p-5">
                <span className="eyebrow">{tag}</span>
                <p className="mt-3 text-[17px] font-medium tracking-[-0.01em]" style={{ color: "var(--accent)" }}>
                  {verb}
                </p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--muted)]">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ industries */}
      <section className="border-y border-[var(--border)] bg-[color-mix(in_srgb,var(--panel)_30%,transparent)]">
        <div className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-xl">
              <p className="eyebrow mb-2.5">One platform, many trades</p>
              <h2 className="section-title">If you quote work and deliver it, it fits.</h2>
              <p className="mt-3 text-[13px] text-[var(--muted)]">
                Configure service categories, tax, quotation templates and currency per workspace.
                No separate apps for each trade.
              </p>
            </div>
            <Link href="/industries" className="btn">
              Explore industries
              <Icon name="arrow" size={14} />
            </Link>
          </div>
          <div className="mt-7">
            <IndustryChips />
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------------- pricing */}
      <section className="mx-auto max-w-[1180px] px-5 py-20 sm:px-8">
        <SectionHeader
          eyebrow="Pricing"
          title="Plans that scale with the crew"
          body="Every plan starts with a 14-day trial. Billing is in USD; your customers can still be invoiced in the currency they pay."
          align="center"
        />
        <PricingCards compact />
        <p className="mt-5 text-center text-[11.5px] text-[var(--faint)]">
          Need branches, custom workflows or onboarding?{" "}
          <Link href="/contact" className="underline decoration-[var(--border-strong)] underline-offset-4">
            Talk to AlphaTech
          </Link>
          .
        </p>
      </section>

      {/* ---------------------------------------------------------- testimonials */}
      <section className="mx-auto max-w-[1180px] px-5 pb-20 sm:px-8">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <p className="eyebrow">Scenario walkthroughs</p>
          <span className="chip chip-warn text-[10px]">Illustrative demo content</span>
        </div>
        <p className="mb-6 max-w-2xl text-[12px] leading-relaxed text-[var(--faint)]">
          AlphaTech is newly launched, so no verified customer testimonials are published yet.
          The scenarios below are illustrative composites showing typical contractor workflows — they
          are not quotes from named customers.
        </p>
        <div className="grid gap-3.5 md:grid-cols-3">
          {[
            {
              role: "Electrical contractor · Harare",
              text: "A fault-finding call-out becomes a quote the same afternoon, then a scheduled job, then an EcoCash deposit against a USD invoice.",
              metric: "Enquiry → deposit",
            },
            {
              role: "Plumbing and maintenance · Bulawayo",
              text: "Recurring property maintenance is billed monthly per site, with materials tracked to reorder level so the next call-out is not delayed.",
              metric: "Recurring revenue",
            },
            {
              role: "Renovation builder · Lusaka",
              text: "A multi-stage renovation runs as one project with milestone invoices, so the client always knows what was billed against what was built.",
              metric: "Project billing",
            },
          ].map((s) => (
            <figure key={s.role} className="glass flex flex-col p-5">
              <div className="mb-3 flex gap-0.5 text-[var(--accent)]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Icon key={i} name="star" size={12} />
                ))}
              </div>
              <blockquote className="flex-1 text-[13px] leading-relaxed text-[var(--muted)]">
                “{s.text}”
              </blockquote>
              <figcaption className="mt-4 border-t border-[var(--border)] pt-3">
                <p className="text-[12px] font-medium">{s.role}</p>
                <p className="mt-0.5 text-[10.5px] text-[var(--faint)]">{s.metric} · illustrative scenario</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ FAQ */}
      <section className="mx-auto max-w-[1180px] px-5 pb-20 sm:px-8">
        <SectionHeader eyebrow="Questions" title="Straight answers" align="center" />
        <Faq items={faqs} />
      </section>

      {/* ------------------------------------------------------------------ CTA */}
      <section className="mx-auto max-w-[1180px] px-5 pb-4 sm:px-8">
        <div
          className="relative overflow-hidden rounded-[24px] border p-8 text-center sm:p-14"
          style={{
            borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
            background:
              "radial-gradient(700px 260px at 50% 0%, color-mix(in srgb, var(--accent) 18%, transparent), transparent 70%), var(--panel)",
          }}
        >
          <p className="eyebrow mb-3">AlphaTech</p>
          <h2 className="section-title mx-auto max-w-2xl">Your next job deserves a system, not a spreadsheet.</h2>
          <p className="mx-auto mt-3 max-w-lg text-[13px] text-[var(--muted)]">
            Create a workspace in under two minutes. Bring your pipeline, your crew and your money
            into the same place.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Link href="/register" className="btn btn-primary btn-lg">
              Create your workspace
            </Link>
            <Link href="/contact" className="btn btn-lg">
              Book a walkthrough
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
