import Link from "next/link";
import { Logo } from "@/components/icons";
import { Icon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { logoutAction } from "@/app/actions/auth";

const links = [
  { href: "/admin/dashboard", label: "Overview", icon: "home" as const },
  { href: "/admin/businesses", label: "Businesses", icon: "building" as const },
  { href: "/admin/subscriptions", label: "Subscriptions", icon: "receipt" as const },
  { href: "/admin/users", label: "Users", icon: "users" as const },
  { href: "/admin/settings", label: "Platform settings", icon: "settings" as const },
  { href: "/admin/audit-logs", label: "Audit logs", icon: "shield" as const },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireSuperAdmin();

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-4 px-4 sm:px-6">
          <Link href="/admin/dashboard" className="flex items-center gap-2">
            <Logo size={24} />
            <span className="chip chip-accent text-[9.5px]">Super Admin</span>
          </Link>
          <nav className="hidden items-center gap-0.5 md:flex">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] text-[var(--muted)] transition hover:bg-[var(--panel)] hover:text-[var(--text)]"
              >
                <Icon name={l.icon} size={13} /> {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <Link href="/app/dashboard" className="btn btn-sm">
              Workspace
            </Link>
            <ThemeToggle compact />
            <Avatar name={admin.name} color={admin.avatarColor} size={26} />
            <form action={logoutAction}>
              <button className="btn btn-ghost btn-sm px-1.5" aria-label="Sign out">
                <Icon name="logout" size={14} />
              </button>
            </form>
          </div>
        </div>
        <div className="overflow-x-auto border-t border-[var(--border)] px-2 md:hidden">
          <div className="flex gap-1 py-1.5">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="shrink-0 rounded-lg px-2.5 py-1 text-[11px] text-[var(--muted)]">
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
