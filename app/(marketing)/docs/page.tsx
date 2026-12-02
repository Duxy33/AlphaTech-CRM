import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Faq } from "@/components/marketing";
import { PageIntro } from "@/components/marketing-sections";
import { ROLES } from "@/lib/rbac";
import { PAYMENT_METHODS } from "@/lib/money";

export const metadata: Metadata = {
  title: "Documentation & Help Centre",
  description:
    "AlphaTech Contractor CRM help centre: getting started, money rules, roles, AI assistant, automations and data isolation.",
};

const sections = [
  {
    id: "start",
    title: "Getting started",
    items: [
      ["Create your workspace", "Register with a business name, industry and base currency. You become the Business Owner and a 14-day trial starts."],
      ["Add your team", "Settings → Team. Add a member by email with a role; they receive a temporary password you can share securely."],
      ["Set money defaults", "Settings → Business sets tax rate, quotation and invoice prefixes, target revenue and base currency."],
      ["Bring in real work", "Create a customer, capture a lead, then move it through the pipeline as the conversation progresses."],
      ["Quote, job, invoice", "Accept a quotation to generate a draft job and invoice, then record payments against the invoice."],
    ],
  },
  {
    id: "money",
    title: "How money is handled",
    items: [
      ["One currency per document", "Quotations, invoices and payments each carry their own currency code. Nothing is silently converted at display time."],
      ["Balances are per invoice", "An invoice balance is total minus recorded payments in the same currency. Overpayment is prevented by validation."],
      ["Partial payments", "Record any amount up to the outstanding balance. Multiple payments are allowed with method and reference."],
      ["Exchange rates", "Reports that combine currencies use the stored rate for the payment or the workspace rate table. The rate is shown."],
      ["Payment confirmation", "A payment is only recorded by an authorised user or a configured provider adapter. AlphaTech does not assume a payment cleared."],
      ["Audit trail", "Creating or changing money records writes an audit entry with the actor, time and metadata."],
    ],
  },
  {
    id: "roles",
    title: "Roles & permissions",
    items: ROLES.map((r) => [r.label, r.hint] as [string, string]),
  },
  {
    id: "ai",
    title: "AI assistant",
    items: [
      ["What it reads", "A snapshot of your open pipeline, overdue invoices, active jobs and recent activity — scoped to the active workspace only."],
      ["What it produces", "Drafts, summaries, qualification notes, quotation suggestions and written reports."],
      ["What it cannot do", "Issue invoices, record payments, change financial records, or contact customers. Those remain human actions."],
      ["Configuration", "The provider is OpenAI-compatible and configured server-side. Without a key, the assistant shows its setup state instead of inventing output."],
    ],
  },
  {
    id: "automations",
    title: "Automations",
    items: [
      ["Triggers", "New lead, quotation accepted, invoice overdue, job completed, payment received, stage changed."],
      ["Actions", "Create a task, notify the workspace, assign an owner, move a stage, or queue an email draft for review."],
      ["Executions", "Every run is logged with status and message. Skipped conditions are recorded rather than silently ignored."],
      ["Safety", "Automations never send external messages or move money. Email actions create drafts only."],
    ],
  },
  {
    id: "data",
    title: "Data isolation & security",
    items: [
      ["Tenant scoping", "Every business record stores a businessId. All queries in the application filter by the active membership's business."],
      ["Server-side authorisation", "Roles are checked on the server for pages and actions, not just hidden in the UI."],
      ["Sessions", "Passwords are hashed with scrypt and salted. Sessions are opaque random tokens stored hashed, revocable per device."],
      ["Attachments", "Files are stored per business and only served to members of that business."],
      ["Audit logs", "Sensitive changes are recorded and readable by administrators."],
    ],
  },
];

const faqs = [
  {
    q: "How do I switch between businesses?",
    a: "Use the workspace switcher at the top of the sidebar. Every page, report and AI prompt then uses the selected business only.",
  },
  {
    q: "Can I invoice in a different currency to my base currency?",
    a: "Yes. The base currency drives reporting; each invoice chooses its own currency. Record an exchange rate for combined reporting.",
  },
  {
    q: "What payment methods are supported?",
    a: `Currently: ${PAYMENT_METHODS.map((m) => m.label).join(", ")}. Provider adapters can be configured per business.`,
  },
  {
    q: "Is there an API?",
    a: "The application is built on a typed server layer with tenant-scoped queries. A public API and mobile clients are the next surface; they are not enabled in this deployment.",
  },
];

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8">
      <PageIntro
        eyebrow="Documentation"
        title="Help centre"
        body="How AlphaTech handles the things that matter: money, permissions, AI boundaries and tenant isolation."
        action={
          <Link href="/register" className="btn">
            Create workspace
          </Link>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <nav className="lg:sticky lg:top-24 lg:self-start">
          <p className="eyebrow mb-3">On this page</p>
          <ul className="space-y-1">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] text-[var(--muted)] transition hover:bg-[var(--panel)] hover:text-[var(--text)]"
                >
                  <Icon name="chevron" size={12} className="text-[var(--faint)]" />
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
          <div className="glass mt-5 p-4">
            <p className="text-[11.5px] font-medium">Still stuck?</p>
            <p className="mt-1 text-[11.5px] text-[var(--muted)]">Send the team the detail.</p>
            <Link href="/contact" className="btn btn-sm mt-2.5 w-full">
              Contact support
            </Link>
          </div>
        </nav>

        <div className="space-y-10">
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-24">
              <h2 className="mb-4 text-[18px] font-medium tracking-[-0.01em]">{s.title}</h2>
              <div className="space-y-2.5">
                {s.items.map(([title, body]) => (
                  <details key={title} className="glass px-5 py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13px] font-medium">
                      {title}
                      <Icon name="plus" size={14} className="shrink-0 text-[var(--faint)]" />
                    </summary>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--muted)]">{body}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}

          <section>
            <h2 className="mb-4 text-[18px] font-medium">Common questions</h2>
            <Faq items={faqs} />
          </section>
        </div>
      </div>
    </div>
  );
}
