import { Badge, Empty, PageHeader, Panel, PanelHead, Table } from "@/components/ui";
import { updateInquiryStatus } from "@/app/actions/admin";
import { prisma } from "@/lib/db";
import { INDUSTRIES, PLANS } from "@/lib/catalog";
import { CURRENCIES, money } from "@/lib/money";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Platform settings" };

export default async function AdminSettingsPage() {
  const [inquiries, businesses] = await Promise.all([
    prisma.contactInquiry.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.business.findMany({
      select: { id: true, name: true, industry: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const byIndustry = INDUSTRIES.map((i) => ({
    ...i,
    count: businesses.filter((b) => b.industry === i.slug).length,
  }));

  return (
    <div>
      <PageHeader
        eyebrow="Configuration"
        title="Platform settings"
        subtitle="Industry catalogue, supported currencies, plan reference prices and website enquiries."
      />

      <div className="grid gap-3 xl:grid-cols-[1fr_1fr]">
        <Panel>
          <PanelHead title="Industry catalogue" subtitle="Configuration over one shared engine" icon="building" />
          <Table head={["Industry", "Profile", "Tenants"]}>
            {byIndustry.map((i) => (
              <tr key={i.slug}>
                <td className="font-medium">{i.name}</td>
                <td className="text-[10.5px] text-[var(--faint)]">{i.categories.length} service categories</td>
                <td className="numeric text-[11px] text-[var(--muted)]">{i.count}</td>
              </tr>
            ))}
          </Table>
          <p className="mt-3 text-[10px] leading-relaxed text-[var(--faint)]">
            Industry profiles are defined in <code>lib/catalog.ts</code> and shared by every tenant. New
            industries do not require a new application or schema.
          </p>
        </Panel>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Supported currencies" icon="wallet" />
            <div className="flex flex-wrap gap-1.5">
              {CURRENCIES.map((c) => (
                <span key={c.code} className="chip text-[10.5px]">
                  {c.code} · {c.label}
                </span>
              ))}
            </div>
            <p className="mt-3 text-[10px] text-[var(--faint)]">
              Each tenant selects a base currency; documents may use any of these with recorded rates.
            </p>
          </Panel>

          <Panel>
            <PanelHead title="Plan reference prices" icon="receipt" />
            <Table head={["Plan", "Price", "Seats", "Tagline"]}>
              {PLANS.map((p) => (
                <tr key={p.id}>
                  <td className="font-medium">{p.name}</td>
                  <td className="numeric text-[11px]">{p.priceCents ? `${money(p.priceCents, p.currency)}/mo` : "custom"}</td>
                  <td className="numeric text-[11px]">{p.seats}</td>
                  <td className="text-[10.5px] text-[var(--faint)]">{p.tagline}</td>
                </tr>
              ))}
            </Table>
          </Panel>

          <Panel>
            <PanelHead title="Platform facts" />
            <dl className="space-y-1.5 text-[11.5px]">
              {[
                ["Tenancy", "Shared database, tenant column on every record"],
                ["Access control", "Server-enforced per page and action"],
                ["Sessions", "Opaque tokens, hashed at rest, revocable"],
                ["AI provider", "OpenAI-compatible, server-side key only"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-[var(--border)] pb-1.5 last:border-0">
                  <dt className="text-[var(--faint)]">{k}</dt>
                  <dd className="text-right text-[var(--muted)]">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>

      <Panel className="mt-3">
        <PanelHead title="Website enquiries" subtitle={`${inquiries.filter((i) => i.status === "NEW").length} new`} icon="mail" />
        {inquiries.length === 0 ? (
          <Empty icon="mail" title="No enquiries yet" hint="Messages from the public contact form arrive here." />
        ) : (
          <Table head={["Received", "Contact", "Industry", "Message", "Status", "Update"]}>
            {inquiries.map((i) => (
              <tr key={i.id}>
                <td className="text-[10px] text-[var(--faint)]">{fmtDateTime(i.createdAt)}</td>
                <td>
                  <p className="text-[11.5px] font-medium">{i.name}</p>
                  <p className="text-[10px] text-[var(--faint)]">{i.email}{i.phone ? ` · ${i.phone}` : ""}</p>
                  {i.company && <p className="text-[9.5px] text-[var(--faint)]">{i.company}</p>}
                </td>
                <td className="text-[10.5px] text-[var(--muted)]">{i.industry ?? "—"}</td>
                <td className="max-w-[320px] text-[10.5px] text-[var(--muted)]">{i.message}</td>
                <td><Badge value={i.status} /></td>
                <td>
                  <form action={updateInquiryStatus} className="flex gap-1">
                    <input type="hidden" name="id" value={i.id} />
                    <select name="status" defaultValue={i.status} className="select h-7 w-[96px] py-0 text-[10px]">
                      {["NEW", "CONTACTED", "CLOSED"].map((s) => (
                        <option key={s} value={s}>{s.toLowerCase()}</option>
                      ))}
                    </select>
                    <button className="btn btn-sm h-7 px-2" type="submit">Save</button>
                  </form>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
