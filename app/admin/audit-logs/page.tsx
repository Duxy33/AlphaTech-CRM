import { PageHeader, Panel, PanelHead } from "@/components/ui";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Audit logs" };

export default async function AdminAuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  const params = await searchParams;
  const query = (params.action ?? "").trim();

  const logs = await prisma.auditLog.findMany({
    where: query ? { action: { contains: query } } : {},
    include: { business: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return (
    <div>
      <PageHeader
        eyebrow="Governance"
        title="Audit logs"
        subtitle="Platform and tenant events. Financial actions record actor, timestamp and metadata."
      />

      <Panel>
        <PanelHead
          title={`${logs.length} entries`}
          subtitle="Newest first, capped at 150"
          action={
            <form action="/admin/audit-logs" className="flex gap-1.5">
              <input name="action" defaultValue={query} className="input h-8 w-[180px] text-[11px]" placeholder="Filter action…" />
              <button className="btn btn-sm h-8" type="submit">Filter</button>
            </form>
          }
        />
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Workspace</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Metadata</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap text-[10px] text-[var(--faint)]">{fmtDateTime(l.createdAt)}</td>
                  <td className="text-[11px] text-[var(--muted)]">{l.business?.name ?? "platform"}</td>
                  <td className="text-[11px]">{l.actorName ?? "System"}</td>
                  <td className="text-[11px]">
                    <span className="chip text-[9.5px]">{l.action}</span>
                  </td>
                  <td className="text-[10px] text-[var(--faint)]">{l.entityType}</td>
                  <td className="max-w-[280px] truncate text-[10px] text-[var(--faint)]">{l.metadata ?? "—"}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[12px] text-[var(--muted)]">
                    No audit entries match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
