import { Badge, PageHeader, Panel, PanelHead, Table } from "@/components/ui";
import { setPlatformRole, setUserActive } from "@/app/actions/admin";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Users" };

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const users = await prisma.user.findMany({
    include: { memberships: { include: { business: { select: { name: true } } } }, _count: { select: { sessions: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Identity"
        title="Platform users"
        subtitle="Accounts across all tenants. Super Admin can suspend accounts and grant platform roles — not read tenant records."
      />

      {params.error === "self" && (
        <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--warn)_35%,transparent)] p-2.5 text-[11.5px] text-[var(--warn)]">
          You cannot change your own account from this console.
        </p>
      )}

      <Panel>
        <PanelHead title={`${users.length} accounts`} subtitle="Suspending a user revokes their active sessions" />
        <Table head={["User", "Workspaces", "Platform role", "Last login", "Sessions", ""]}>
          {users.map((u) => (
            <tr key={u.id}>
              <td>
                <p className="font-medium">{u.name}</p>
                <p className="text-[10px] text-[var(--faint)]">{u.email}</p>
              </td>
              <td className="text-[10.5px] text-[var(--muted)]">
                {u.memberships.length === 0
                  ? "—"
                  : u.memberships.map((m) => `${m.business.name} (${m.role.toLowerCase()})`).join(", ")}
              </td>
              <td>
                <form action={setPlatformRole} className="flex items-center gap-1">
                  <input type="hidden" name="id" value={u.id} />
                  <select name="platformRole" defaultValue={u.platformRole} className="select h-7 w-[112px] py-0 text-[10px]">
                    <option value="USER">USER</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  </select>
                  <button className="btn btn-sm h-7 px-2" type="submit">Set</button>
                </form>
              </td>
              <td className="text-[10px] text-[var(--faint)]">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "Never"}</td>
              <td className="numeric text-[11px] text-[var(--muted)]">{u._count.sessions}</td>
              <td>
                <div className="flex items-center gap-1.5">
                  <Badge value={u.isActive ? "ACTIVE" : "INACTIVE"} />
                  <form action={setUserActive}>
                    <input type="hidden" name="id" value={u.id} />
                    <button className={`btn btn-sm ${u.isActive ? "btn-danger" : ""}`} type="submit">
                      {u.isActive ? "Suspend" : "Restore"}
                    </button>
                  </form>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </div>
  );
}
