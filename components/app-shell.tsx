"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, Logo, type IconName } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { switchBusinessAction, logoutAction } from "@/app/actions/auth";
import { industryName } from "@/lib/catalog";

type NavGroup = {
  label: string;
  items: { href: string; label: string; icon: IconName; badge?: "leads" | "invoices" | "inbox" }[];
};

export type ShellTenant = {
  user: { name: string; email: string; avatarColor: string; platformRole: string };
  business: { name: string; industry: string; baseCurrency: string };
  role: string;
  memberships: { businessId: string; name: string; role: string }[];
};

export function AppShell({
  tenant,
  groups,
  counts,
  themeControl,
  children,
}: {
  tenant: ShellTenant;
  groups: NavGroup[];
  counts: { leads: number; invoices: number; inbox: number };
  themeControl: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const activeFor = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const current = groups.flatMap((g) => g.items).find((i) => activeFor(i.href));

  return (
    <div className="min-h-dvh">
      {/* mobile backdrop */}
      {open && (
        <button
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] backdrop-blur-2xl transition-transform duration-200 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[var(--border)] px-4">
          <Link href="/app/dashboard" onClick={() => setOpen(false)}>
            <Logo size={26} />
          </Link>
          <button className="btn btn-ghost btn-sm lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <Icon name="x" size={15} />
          </button>
        </div>

        <div className="border-b border-[var(--border)] p-2.5">
          <details className="group relative">
            <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-[11px] border border-[var(--border)] bg-[var(--panel)] px-2.5 py-2 transition hover:border-[var(--border-strong)]">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[11px] font-semibold"
                style={{ background: "color-mix(in srgb, var(--accent) 18%, transparent)", color: "var(--accent)" }}
              >
                {tenant.business.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-medium">{tenant.business.name}</span>
                <span className="block truncate text-[10px] text-[var(--faint)]">
                  {industryName(tenant.business.industry)} · {tenant.business.baseCurrency}
                </span>
              </span>
              <Icon name="chevron" size={13} className="rotate-90 text-[var(--faint)] transition group-open:-rotate-90" />
            </summary>
            <div className="absolute inset-x-0 top-full z-50 mt-1.5 rounded-[12px] border border-[var(--border-strong)] bg-[var(--panel-solid)] p-1.5 shadow-2xl">
              <p className="px-2 py-1 text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">Workspaces</p>
              {tenant.memberships.map((m) => (
                <form key={m.businessId} action={switchBusinessAction}>
                  <input type="hidden" name="businessId" value={m.businessId} />
                  <button
                    type="submit"
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition hover:bg-[var(--panel)]"
                  >
                    <span className="truncate">{m.name}</span>
                    {m.name === tenant.business.name && <Icon name="check" size={12} className="text-[var(--accent)]" />}
                  </button>
                </form>
              ))}
              <Link
                href="/app/settings#workspaces"
                className="mt-1 flex items-center gap-1.5 rounded-lg border-t border-[var(--border)] px-2 py-2 text-[11.5px] text-[var(--muted)] hover:text-[var(--text)]"
              >
                <Icon name="plus" size={12} /> New workspace
              </Link>
            </div>
          </details>
        </div>

        <nav className="scroll-thin flex-1 overflow-y-auto px-2.5 py-3">
          {groups.map((group) => (
            <div key={group.label} className="mb-4">
              <p className="mb-1 px-2 text-[9.5px] font-medium uppercase tracking-[0.13em] text-[var(--faint)]">
                {group.label}
              </p>
              {group.items.map((item) => {
                const badge = item.badge ? counts[item.badge] : 0;
                return (
                  <Link key={item.href} href={item.href} className="navlink" data-active={activeFor(item.href)}>
                    <Icon name={item.icon} size={15} />
                    <span className="flex-1">{item.label}</span>
                    {badge > 0 && (
                      <span className="numeric rounded-full bg-[var(--panel-2)] px-1.5 py-0.5 text-[10px] text-[var(--muted)]">
                        {badge > 99 ? "99+" : badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--border)] p-2.5">
          {tenant.user.platformRole === "SUPER_ADMIN" && (
            <Link href="/admin/dashboard" className="navlink mb-1">
              <Icon name="shield" size={15} />
              <span className="flex-1">Super Admin</span>
              <Icon name="chevron" size={12} />
            </Link>
          )}
          <div className="flex items-center gap-2 rounded-[10px] px-2 py-1.5">
            <Avatar name={tenant.user.name} color={tenant.user.avatarColor} size={28} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-medium">{tenant.user.name}</p>
              <p className="truncate text-[9.5px] uppercase tracking-[0.08em] text-[var(--faint)]">
                {tenant.role.replaceAll("_", " ")}
              </p>
            </div>
            <form action={logoutAction}>
              <button className="btn btn-ghost btn-sm px-1.5" aria-label="Sign out" title="Sign out">
                <Icon name="logout" size={14} />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_80%,transparent)] px-3 backdrop-blur-xl sm:px-5">
          <div className="lg:hidden">
            <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)} aria-label="Open navigation">
              <Icon name="menu" size={17} />
            </button>
          </div>
          <div className="hidden items-center gap-1.5 text-[11.5px] text-[var(--faint)] sm:flex">
            <span>{tenant.business.name}</span>
            <Icon name="chevron" size={11} />
            <span className="text-[var(--text)]">{current?.label ?? "Workspace"}</span>
          </div>
          <form action="/app/search" className="ml-auto flex max-w-[290px] flex-1 items-center">
            <div className="relative w-full">
              <Icon
                name="search"
                size={13}
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[var(--faint)]"
              />
              <input
                name="q"
                placeholder="Search customers, jobs, invoices…"
                className="input h-8 py-0 pl-7 text-[12px]"
                aria-label="Search workspace"
              />
            </div>
          </form>
          <Link
            href="/app/dashboard#alerts"
            className="btn btn-ghost btn-sm relative px-2"
            aria-label="Workspace alerts"
            title="Workspace alerts"
          >
            <Icon name="bell" size={15} />
            {counts.inbox > 0 && (
              <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            )}
          </Link>
          {themeControl}
          <Link href="/app/settings" className="hidden sm:block" aria-label="Account settings">
            <Avatar name={tenant.user.name} color={tenant.user.avatarColor} size={26} />
          </Link>
        </header>

        <main className="px-3 py-5 sm:px-5 sm:py-6 lg:px-7">{children}</main>
      </div>
    </div>
  );
}
