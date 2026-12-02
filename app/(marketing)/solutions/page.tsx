import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { PageIntro } from "@/components/marketing-sections";
import { ROLES } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "Solutions",
  description:
    "AlphaTech Contractor CRM solutions for owners, sales teams, project managers, accountants and field technicians — plus multi-branch operations.",
};

const solutions: {
  icon: IconName;
  audience: string;
  title: string;
  body: string;
  points: string[];
}[] = [
  {
    icon: "target",
    audience: "Business owner",
    title: "Know the number before month end",
    body: "A single dashboard for collected revenue, open pipeline, weighted forecast and receivables — per currency.",
    points: ["Won vs target this month", "Weighted forecast by stage probability", "Overdue invoices at a glance", "Job margin after expenses"],
  },
  {
    icon: "funnel",
    audience: "Sales team",
    title: "Never lose a follow-up",
    body: "Every enquiry gets a stage, a value, an owner and a next action with a due date you can chase.",
    points: ["Lead scoring and source tracking", "Pipeline board with stage totals", "Activity agenda and overdue flags", "AI-assisted first response draft"],
  },
  {
    icon: "briefcase",
    audience: "Project manager",
    title: "Jobs that stay on schedule",
    body: "Schedule crews on a real calendar, track progress, and keep site documents against the job.",
    points: ["Job status and priority", "Project grouping with budgets", "Crew assignment by team", "Task lists with due dates"],
  },
  {
    icon: "receipt",
    audience: "Accounts",
    title: "Reconcile without retyping",
    body: "Invoice from the accepted quote, record part-payments across mobile money and bank, and keep an audit trail.",
    points: ["Quotation → invoice conversion", "Partial payments and balances", "Payment method references", "Aging and currency exposure"],
  },
  {
    icon: "users",
    audience: "Field technician",
    title: "Only what you need on site",
    body: "Technicians see assigned work, addresses, tasks and status updates without access to business finances.",
    points: ["Role-scoped access", "Mobile-friendly job list", "Task completion", "Notes captured against the job"],
  },
  {
    icon: "building",
    audience: "Multi-branch groups",
    title: "Separate books, one login",
    body: "Each branch is its own workspace with its own currency, industry settings, team and reports.",
    points: ["Workspace switcher", "Independent pipelines and money", "Branch-level reporting", "Central Super Admin governance"],
  },
];

const compared = [
  ["Spreadsheets", "Re-typed quotes, broken formulas, no audit trail", "One connected record per job"],
  ["Generic CRM", "Leads but no delivery, no money, no materials", "CRM plus operations plus finance"],
  ["Accounting only", "Knows invoices, not what the job cost", "Job-level profitability with expenses"],
  ["Several tools", "Monthly cost, sync failures, duplicates", "One workspace, one permission model"],
];

export default function SolutionsPage() {
  return (
    <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8">
      <PageIntro
        eyebrow="Solutions"
        title="Built around the people doing the work"
        body="The same system serves the owner reading cash flow, the salesperson chasing a quote, the crew on site and the accountant reconciling EcoCash."
        action={
          <Link href="/register" className="btn btn-primary">
            Start free trial
          </Link>
        }
      />

      <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        {solutions.map((s) => (
          <section key={s.audience} className="glass glass-hover flex flex-col p-5">
            <div className="flex items-center justify-between">
              <span
                className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border"
                style={{
                  borderColor: "color-mix(in srgb, var(--accent) 26%, transparent)",
                  background: "color-mix(in srgb, var(--accent) 11%, transparent)",
                  color: "var(--accent)",
                }}
              >
                <Icon name={s.icon} size={16} />
              </span>
              <span className="chip">{s.audience}</span>
            </div>
            <h2 className="mt-4 text-[15px] font-medium tracking-[-0.01em]">{s.title}</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--muted)]">{s.body}</p>
            <ul className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-4">
              {s.points.map((p) => (
                <li key={p} className="flex gap-2 text-[12px] text-[var(--muted)]">
                  <Icon name="check" size={12} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                  {p}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="mt-16">
        <h2 className="section-title mb-2">Why not just use what you have?</h2>
        <p className="mb-6 max-w-2xl text-[13px] text-[var(--muted)]">
          Every alternative works for one slice of the job. The cost shows up later, when the same
          information has to be rebuilt somewhere else.
        </p>
        <div className="glass overflow-hidden p-0">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Approach</th>
                  <th>What it misses</th>
                  <th>With AlphaTech</th>
                </tr>
              </thead>
              <tbody>
                {compared.map((row) => (
                  <tr key={row[0]}>
                    <td className="font-medium">{row[0]}</td>
                    <td className="text-[var(--muted)]">{row[1]}</td>
                    <td>
                      <span className="flex items-center gap-1.5">
                        <Icon name="check" size={12} className="text-[var(--ok)]" />
                        {row[2]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="text-[19px] font-medium">Business roles available</h2>
        <p className="mt-1 text-[12.5px] text-[var(--muted)]">
          Permissions are enforced on the server for every page and action.
        </p>
        <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r) => (
            <div key={r.value} className="glass-soft p-3.5">
              <p className="text-[12.5px] font-medium">{r.label}</p>
              <p className="mt-1 text-[11.5px] leading-snug text-[var(--faint)]">{r.hint}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
