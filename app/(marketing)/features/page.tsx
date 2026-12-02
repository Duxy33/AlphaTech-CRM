import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Faq, PageIntro } from "@/components/marketing-sections";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Every AlphaTech Contractor CRM module: pipeline, customers, communications, jobs, projects, scheduling, quotations, invoices, multi-currency payments, expenses, inventory, employees, AI assistant, automation, reviews and reporting.",
};

const groups = [
  {
    title: "Win the work",
    body: "Enquiries turn into qualified opportunities with an owner, a value and a next action — not a WhatsApp thread.",
    items: [
      ["Lead capture & scoring", "Capture from web, phone, referral or walk-in; score, categorise and assign."],
      ["Seven-stage pipeline", "New → Contacted → Qualified → Proposal → Negotiation → Won/Lost with weighted forecast."],
      ["Customer records", "One profile per customer with jobs, quotes, invoices, payments and balances attached."],
      ["Unified inbox", "Email, WhatsApp, SMS and web threads stored against the customer or lead."],
      ["Follow-up activities", "Calls, meetings, tasks and notes with due dates and overdue detection."],
    ],
  },
  {
    title: "Deliver the work",
    body: "Site work is scheduled, assigned, tracked and costed — with the paperwork already connected.",
    items: [
      ["Jobs", "Status, priority, schedule, address, manager, progress and contract value."],
      ["Projects", "Group jobs under a project with budget, timeline and completion tracking."],
      ["Crew calendar", "Month view of scheduled jobs and follow-ups per business."],
      ["Tasks", "Job and project tasks assigned to team members with due dates."],
      ["Employees & teams", "Trade, department, rate and status, organised into teams."],
      ["Attachments", "Site photos and documents stored against business records."],
    ],
  },
  {
    title: "Get paid properly",
    body: "Quotation, invoice, payment and expense share one currency-aware ledger.",
    items: [
      ["Quotations", "Line items, tax, discount, validity, terms, templates and printable output."],
      ["Invoices", "Issue from an accepted quote, track balance, part-payments and aging."],
      ["Multi-currency", "USD, ZiG, ZAR, BWP, GBP, EUR, AED and more, with recorded exchange rates."],
      ["Payment rails", "Cash, EcoCash, OneMoney, InnBucks, bank transfer, card and other methods."],
      ["Expenses & profitability", "Cost per job against invoiced revenue, by category."],
      ["Inventory & suppliers", "Stock levels, reorder alerts, suppliers and purchase orders."],
    ],
  },
  {
    title: "Run the business",
    body: "The owner view: forecast, conversion, cash collection, utilisation and where margin leaks.",
    items: [
      ["Dashboard", "Won revenue, open pipeline, weighted forecast, win rate, next best move, today's agenda."],
      ["Reports", "Revenue by month and currency, aging receivables, lead conversion, top customers, job margin."],
      ["AI assistant", "Grounded summaries, lead qualification, draft replies and quotation drafts."],
      ["Automations", "Internal tasks and alerts on new leads, accepted quotes and overdue invoices."],
      ["Reviews", "Collect and publish customer feedback against completed jobs."],
      ["Audit log", "Every sensitive action recorded with actor, time and metadata."],
    ],
  },
  {
    title: "Administer the platform",
    body: "Multi-tenant control without touching customer records by accident.",
    items: [
      ["Workspaces & switching", "One login, several businesses, hard tenant scoping on every query."],
      ["Roles & permissions", "Eight business roles from Owner to Employee, plus AlphaTech Super Admin."],
      ["Subscriptions", "Plan, seats, status and trial period per business."],
      ["Industry configuration", "Service categories, tax rate, currency, quotation and invoice prefixes."],
      ["Integrations", "AI provider and payment-provider adapters configured server-side."],
      ["Notifications", "Workspace alerts for assignments, overdue money and automation results."],
    ],
  },
];

const faqs = [
  {
    q: "Can I customise quotation templates?",
    a: "Each workspace sets its notes, terms, tax rate and number prefix, and can pick a template variant. The printable quotation reflects those settings.",
  },
  {
    q: "What happens to a lead I mark Lost?",
    a: "It leaves the open pipeline and weighted forecast but stays in reporting so you can see conversion by source and stage.",
  },
  {
    q: "Are automations able to email customers?",
    a: "No. Email actions create a reviewable draft in the inbox. Only a person can send outbound communication.",
  },
];

export default function FeaturesPage() {
  return (
    <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8">
      <PageIntro
        eyebrow="Features"
        title="Connected from enquiry to payment"
        body="AlphaTech is organised the way a contractor works: win it, deliver it, get paid, then read the numbers."
        action={
          <Link href="/register" className="btn btn-primary">
            Start free trial
          </Link>
        }
      />

      <nav className="mb-10 flex flex-wrap gap-2">
        {groups.map((g) => (
          <a key={g.title} href={`#${g.title.replace(/\s+/g, "-").toLowerCase()}`} className="chip glass-hover px-3 py-1.5">
            {g.title}
          </a>
        ))}
      </nav>

      <div className="space-y-12">
        {groups.map((group) => (
          <section key={group.title} id={group.title.replace(/\s+/g, "-").toLowerCase()}>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-[19px] font-medium tracking-[-0.01em]">{group.title}</h2>
                <p className="mt-1 max-w-2xl text-[12.5px] text-[var(--muted)]">{group.body}</p>
              </div>
              <span className="chip">{group.items.length} capabilities</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map(([title, body]) => (
                <div key={title} className="glass glass-hover p-4">
                  <div className="flex items-start gap-2.5">
                    <Icon name="check" size={14} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                    <div>
                      <p className="text-[13px] font-medium">{title}</p>
                      <p className="mt-1 text-[12px] leading-relaxed text-[var(--muted)]">{body}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-16">
        <h2 className="mb-5 text-[19px] font-medium">Feature questions</h2>
        <Faq items={faqs} />
      </div>
    </div>
  );
}
