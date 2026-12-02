import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PageIntro, Prose } from "@/components/marketing-sections";

export const metadata: Metadata = {
  title: "About AlphaTech",
  description:
    "AlphaTech builds contractor business software for Zimbabwe and Southern Africa: one multi-tenant platform, AI-assisted workflows and currency-aware finance.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8">
      <PageIntro
        eyebrow="About"
        title="Software for the businesses that build things"
        body="AlphaTech is a Zimbabwean software company. Contractor CRM is our answer to a specific problem: trades businesses run on skill, but lose money in the gaps between the enquiry and the receipt."
      />

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="glass p-6 sm:p-8">
          <Prose>
            <h2>Why we built this</h2>
            <p>
              A plumber in Harare can diagnose a burst pipe in minutes, then lose an hour rebuilding
              the same job as a WhatsApp quote, a paper invoice and a bank message. A builder can
              finish a renovation on time and still not know whether it made money, because the
              material receipts live in a different place from the invoices.
            </p>
            <p>
              Contractor CRM exists to close those gaps without demanding that a busy contractor
              become an administrator. The system asks for the minimum: who the customer is, what
              was agreed, what it costs, what has been paid.
            </p>
            <h2>What we believe</h2>
            <ul>
              <li>
                <strong>Honest money.</strong> A currency is never blended without a recorded rate. A
                payment is never shown as received without confirmation or a human entry.
              </li>
              <li>
                <strong>Intelligence with restraint.</strong> AI drafts and explains. It does not
                issue documents, move money or speak to customers on its own.
              </li>
              <li>
                <strong>Tenant safety by default.</strong> Every record carries a business, and every
                query is scoped to it. Roles are enforced on the server, not hidden in the interface.
              </li>
              <li>
                <strong>Built for the region, usable anywhere.</strong> EcoCash and ZiG first-class,
                with USD, ZAR, BWP and international rails alongside.
              </li>
            </ul>
            <h2>Where we are going</h2>
            <p>
              The platform is designed to grow into adjacent service industries without forking the
              product: industry profiles are configuration over one shared engine. Mobile
              applications for Android and iOS are the next surface, using the same tenant-safe API.
            </p>
          </Prose>
        </div>

        <div className="space-y-4">
          <div className="glass p-5">
            <p className="eyebrow mb-3">Product facts</p>
            <dl className="space-y-3">
              {[
                ["Owner", "AlphaTech"],
                ["Product", "Contractor CRM & business automation"],
                ["Headquarters", "Harare, Zimbabwe"],
                ["Markets", "Zimbabwe, Southern Africa, international"],
                ["Stack", "Next.js · TypeScript · Prisma · relational SQL"],
                ["Tenancy", "Shared schema with hard tenant scoping"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-[var(--border)] pb-2.5 last:border-0">
                  <dt className="text-[11.5px] text-[var(--faint)]">{k}</dt>
                  <dd className="text-right text-[12px]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="glass p-5">
            <p className="eyebrow mb-2">Design reference</p>
            <p className="text-[12px] leading-relaxed text-[var(--muted)]">
              The smoked-glass direction was studied from the public Sylva CRM demo for interaction
              patterns and layout hierarchy. AlphaTech components, palette, data model and code are
              original.
            </p>
          </div>
          <div className="glass p-5">
            <p className="eyebrow mb-2">Talk to us</p>
            <p className="text-[12px] leading-relaxed text-[var(--muted)]">
              Migration from spreadsheets, multi-branch setup or a walkthrough of the finance model.
            </p>
            <Link href="/contact" className="btn mt-3 w-full">
              Contact AlphaTech
              <Icon name="arrow" size={14} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
