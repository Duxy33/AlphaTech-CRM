import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/marketing";
import { PageIntro } from "@/components/marketing-sections";
import { PricingCards } from "@/components/marketing";
import { Icon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "AlphaTech Contractor CRM pricing: Starter, Growth, Scale and Enterprise plans, billed monthly in USD with a 14-day trial.",
};

const matrix: { group: string; rows: [string, string, string, string][] }[] = [
  {
    group: "Core",
    rows: [
      ["Workspace seats", "3", "10", "30"],
      ["Customers & leads", "Unlimited", "Unlimited", "Unlimited"],
      ["Pipeline & activities", "Yes", "Yes", "Yes"],
      ["Quotations & invoices", "Yes", "Yes", "Yes"],
    ],
  },
  {
    group: "Operations",
    rows: [
      ["Jobs & scheduling", "Basic", "Yes", "Yes"],
      ["Projects & tasks", "—", "Yes", "Yes"],
      ["Inventory & purchase orders", "—", "—", "Yes"],
      ["Employees & teams", "3", "10", "30"],
    ],
  },
  {
    group: "Money",
    rows: [
      ["Currencies per workspace", "1", "Multiple", "Multiple"],
      ["Mobile money methods", "Yes", "Yes", "Yes"],
      ["Exchange-rate records", "—", "Yes", "Yes"],
      ["Job profitability", "—", "Summary", "Detailed"],
    ],
  },
  {
    group: "Intelligence",
    rows: [
      ["AI assistant", "—", "Yes", "Yes"],
      ["Automations", "—", "Yes", "Yes"],
      ["Reports", "Basic", "Standard", "Advanced"],
    ],
  },
];

const faqs = [
  {
    q: "How is a seat counted?",
    a: "A seat is an active membership in a business workspace. Technicians who only need job access still use a seat; the Starter plan includes three.",
  },
  {
    q: "Can I change plan later?",
    a: "Yes, plan changes are handled by AlphaTech Super Admin from the subscription record so billing and seats stay consistent.",
  },
  {
    q: "Is the trial limited?",
    a: "Every new workspace starts a 14-day trial with the Growth feature set. No card is required to begin, and data created during the trial stays in your workspace.",
  },
  {
    q: "How do I pay AlphaTech?",
    a: "Subscription billing is agreed with AlphaTech directly at launch — bank transfer in USD is the default. Customer-facing payments in your own workspace are entirely separate.",
  },
];

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8">
      <PageIntro
        eyebrow="Pricing"
        title="Priced per workspace, not per module"
        body="Start with a 14-day trial on the Growth feature set. Billing is monthly in USD; your customers can be invoiced in the currency they actually pay."
        action={
          <Link href="/register" className="btn btn-primary">
            Start 14-day trial
          </Link>
        }
      />

      <PricingCards />

      <p className="mt-5 flex items-center gap-2 text-[11.5px] text-[var(--faint)]">
        <Icon name="alert" size={13} />
        Prices are launch pricing for AlphaTech and exclude any applicable taxes.
      </p>

      <section className="mt-14">
        <h2 className="mb-4 text-[19px] font-medium">Compare plans</h2>
        <div className="glass overflow-hidden p-0">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Capability</th>
                  <th>Starter</th>
                  <th>Growth</th>
                  <th>Scale</th>
                </tr>
              </thead>
              <tbody>
                {matrix.map((g) => (
                  <>
                    <tr key={g.group}>
                      <td colSpan={4} className="pt-5 pb-1 text-[10px] uppercase tracking-[0.12em] text-[var(--faint)]">
                        {g.group}
                      </td>
                    </tr>
                    {g.rows.map((r) => (
                      <tr key={`${g.group}-${r[0]}`}>
                        <td className="text-[var(--muted)]">{r[0]}</td>
                        <td>{r[1]}</td>
                        <td>{r[2]}</td>
                        <td>{r[3]}</td>
                      </tr>
                    ))}
                  </>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="mt-14">
        <h2 className="mb-4 text-[19px] font-medium">Billing questions</h2>
        <Faq items={faqs} />
      </section>

      <section className="glass mt-12 flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h2 className="text-[16px] font-medium">Need something bespoke?</h2>
          <p className="mt-1 max-w-lg text-[12.5px] text-[var(--muted)]">
            Multi-branch groups, custom workflows and data migration are handled through an
            Enterprise agreement.
          </p>
        </div>
        <Link href="/contact" className="btn btn-primary">
          Contact AlphaTech
        </Link>
      </section>
    </div>
  );
}
