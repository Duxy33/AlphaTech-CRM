import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { PageIntro } from "@/components/marketing-sections";
import { submitInquiry } from "@/app/actions/public";
import { INDUSTRIES } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact AlphaTech about Contractor CRM: walkthroughs, migration, multi-branch setup and support.",
};

const errors: Record<string, string> = {
  missing: "Please add your name, email and a message.",
  email: "That email address does not look right.",
  short: "Please give us a little more detail — at least a sentence.",
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8">
      <PageIntro
        eyebrow="Contact"
        title="Tell us what the business actually does"
        body="A walkthrough is more useful when we know your trade, your currencies and how many people quote work. Replies come from the AlphaTech team."
      />

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <div className="glass p-6 sm:p-8">
          {params.sent && (
            <div className="mb-5 flex items-start gap-2 rounded-[12px] border border-[color-mix(in_srgb,var(--ok)_35%,transparent)] bg-[color-mix(in_srgb,var(--ok)_10%,transparent)] p-3.5">
              <Icon name="check" size={15} className="mt-0.5 text-[var(--ok)]" />
              <div>
                <p className="text-[12.5px] font-medium">Enquiry received</p>
                <p className="mt-0.5 text-[11.5px] text-[var(--muted)]">
                  Your message is stored and visible to the AlphaTech team. We will reply to the email
                  address you provided.
                </p>
              </div>
            </div>
          )}
          {params.error && (
            <div className="mb-5 flex items-start gap-2 rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] p-3.5">
              <Icon name="alert" size={15} className="mt-0.5 text-[var(--danger)]" />
              <p className="text-[12px]">{errors[params.error] ?? "Could not send that. Please check the form."}</p>
            </div>
          )}

          <form action={submitInquiry} className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Your name *</span>
              <input name="name" className="input" required maxLength={120} placeholder="Tendai Moyo" />
            </label>
            <label className="block">
              <span className="label">Email *</span>
              <input name="email" type="email" className="input" required maxLength={160} placeholder="you@business.co.zw" />
            </label>
            <label className="block">
              <span className="label">Business name</span>
              <input name="company" className="input" maxLength={120} placeholder="Hillside Builders" />
            </label>
            <label className="block">
              <span className="label">Phone / WhatsApp</span>
              <input name="phone" className="input" maxLength={40} placeholder="+263 …" />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Industry</span>
              <select name="industry" className="select" defaultValue="construction">
                {INDUSTRIES.map((i) => (
                  <option key={i.slug} value={i.slug}>
                    {i.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="label">What would you like to solve? *</span>
              <textarea
                name="message"
                className="textarea"
                required
                minLength={10}
                maxLength={4000}
                rows={5}
                placeholder="We quote plumbing work in USD and get paid partly in ZiG. We need invoices and payment tracking in one place."
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
              <p className="text-[11px] text-[var(--faint)]">
                Your message is stored in AlphaTech&apos;s enquiry queue. No marketing lists.
              </p>
              <button type="submit" className="btn btn-primary">
                Send enquiry
                <Icon name="arrow" size={14} />
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-4">
          <div className="glass p-5">
            <p className="eyebrow mb-3">Direct</p>
            <ul className="space-y-3 text-[12.5px]">
              <li className="flex items-center gap-2.5">
                <Icon name="mail" size={14} className="text-[var(--accent)]" />
                <span className="text-[var(--muted)]">hello@alphatech.co.zw</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Icon name="phone" size={14} className="text-[var(--accent)]" />
                <span className="text-[var(--muted)]">+263 (0) 24 000 0000</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Icon name="building" size={14} className="text-[var(--accent)]" />
                <span className="text-[var(--muted)]">Harare, Zimbabwe</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Icon name="clock" size={14} className="text-[var(--accent)]" />
                <span className="text-[var(--muted)]">Mon–Fri, 08:00–17:00 CAT</span>
              </li>
            </ul>
          </div>
          <div className="glass p-5">
            <p className="eyebrow mb-2">Already have a workspace?</p>
            <p className="text-[12px] leading-relaxed text-[var(--muted)]">
              Product questions are often answered faster in the help centre, including how
              multi-currency balances and payment confirmation work.
            </p>
            <a href="/docs" className="btn mt-3 w-full">
              Open documentation
            </a>
          </div>
          <div className="glass p-5">
            <p className="eyebrow mb-2">Response expectation</p>
            <p className="text-[11.5px] leading-relaxed text-[var(--faint)]">
              Contacts are triaged by the AlphaTech team. Enquiries submitted outside office hours are
              handled the next business day.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
