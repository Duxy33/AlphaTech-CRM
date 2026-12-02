import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";

export function Panel({
  children,
  className = "",
  padded = true,
  as: Tag = "section",
  id,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
  as?: "section" | "div" | "article";
  id?: string;
}) {
  return (
    <Tag id={id} className={`glass scroll-mt-20 ${padded ? "p-5" : ""} ${className}`}>
      {children}
    </Tag>
  );
}

export function PanelHead({
  title,
  subtitle,
  action,
  icon,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: IconName;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.01em]">
          {icon && <Icon name={icon} size={15} className="text-[var(--accent)]" />}
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-[12px] text-[var(--muted)]">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h1 className="display text-[30px] leading-none sm:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[var(--muted)]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "accent" | "ok" | "danger";
  icon?: IconName;
}) {
  const color =
    tone === "accent"
      ? "var(--accent)"
      : tone === "ok"
        ? "var(--ok)"
        : tone === "danger"
          ? "var(--danger)"
          : "var(--text)";
  return (
    <div className="glass glass-hover p-4">
      <div className="flex items-center justify-between">
        <p className="eyebrow">{label}</p>
        {icon && <Icon name={icon} size={14} className="text-[var(--faint)]" />}
      </div>
      <p className="numeric mt-2.5 text-[26px] leading-none font-medium tracking-[-0.02em]" style={{ color }}>
        {value}
      </p>
      {hint && <p className="mt-2 text-[11.5px] leading-snug text-[var(--faint)]">{hint}</p>}
    </div>
  );
}

const badgeTones: Record<string, string> = {
  NEW: "chip-info",
  CONTACTED: "chip-info",
  QUALIFIED: "chip-accent",
  PROPOSAL: "chip-accent",
  NEGOTIATION: "chip-warn",
  WON: "chip-ok",
  LOST: "chip-danger",
  DRAFT: "",
  SENT: "chip-info",
  ACCEPTED: "chip-ok",
  DECLINED: "chip-danger",
  EXPIRED: "chip-warn",
  PAID: "chip-ok",
  PARTIALLY_PAID: "chip-warn",
  OVERDUE: "chip-danger",
  VOID: "chip-danger",
  SCHEDULED: "chip-info",
  IN_PROGRESS: "chip-accent",
  ON_HOLD: "chip-warn",
  COMPLETED: "chip-ok",
  CANCELLED: "chip-danger",
  ACTIVE: "chip-ok",
  TRIAL: "chip-info",
  PAST_DUE: "chip-danger",
  PENDING: "chip-warn",
  PUBLISHED: "chip-ok",
  HIDDEN: "chip-danger",
  PLANNING: "chip-info",
  OPEN: "chip-info",
  CLOSED: "chip-ok",
  SUCCESS: "chip-ok",
  FAILED: "chip-danger",
  SKIPPED: "chip-warn",
  ORDERED: "chip-info",
  RECEIVED: "chip-ok",
  ON_LEAVE: "chip-warn",
  INACTIVE: "chip-danger",
  TODO: "",
  DONE: "chip-ok",
  URGENT: "chip-danger",
  HIGH: "chip-warn",
  NORMAL: "",
  LOW: "",
};

export function Badge({ value, label }: { value: string; label?: string }) {
  const tone = badgeTones[value] ?? "";
  const text = label ?? value.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
  return <span className={`chip ${tone}`}>{text}</span>;
}

export function Avatar({ name, color, size = 30 }: { name: string; color?: string; size?: number }) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--border)] font-medium"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: color ? `${color}22` : "var(--panel-2)",
        color: color ?? "var(--text)",
      }}
    >
      {initials || "?"}
    </span>
  );
}

export function Empty({
  title,
  hint,
  icon = "sparkles",
  action,
}: {
  title: string;
  hint?: string;
  icon?: IconName;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--border)] px-6 py-10 text-center">
      <span className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--panel)] text-[var(--faint)]">
        <Icon name={icon} size={16} />
      </span>
      <p className="text-[13px] font-medium">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-[12px] text-[var(--muted)]">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
  className = "",
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-[var(--faint)]">{hint}</span>}
    </label>
  );
}

export function SelectField({
  name,
  label,
  options,
  defaultValue,
  children,
  className = "",
  required,
}: {
  name: string;
  label?: string;
  options?: { value: string; label: string }[];
  defaultValue?: string;
  children?: ReactNode;
  className?: string;
  required?: boolean;
}) {
  const el = (
    <select name={name} className="select" defaultValue={defaultValue} required={required}>
      {options?.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {children}
    </select>
  );
  return label ? <Field label={label} className={className}>{el}</Field> : <div className={className}>{el}</div>;
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="progress">
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3">{children}</div>;
}

export function LinkButton({
  href,
  children,
  variant = "ghost",
  size = "sm",
}: {
  href: string;
  children: ReactNode;
  variant?: "ghost" | "solid" | "primary";
  size?: "sm" | "md";
}) {
  const cls = variant === "primary" ? "btn btn-primary" : variant === "solid" ? "btn" : "btn btn-ghost";
  return (
    <Link href={href} className={`${cls} ${size === "sm" ? "btn-sm" : ""}`}>
      {children}
    </Link>
  );
}

export function Table({
  head,
  children,
  empty,
}: {
  head: string[];
  children: ReactNode;
  empty?: string;
}) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {children}
          {empty && (
            <tr>
              <td colSpan={head.length} className="py-8 text-center text-[12px] text-[var(--muted)]">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Callout({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warn" | "ok" | "danger";
  title: string;
  children?: ReactNode;
}) {
  const map = {
    info: { color: "var(--info)", icon: "sparkles" as IconName },
    warn: { color: "var(--warn)", icon: "alert" as IconName },
    ok: { color: "var(--ok)", icon: "check" as IconName },
    danger: { color: "var(--danger)", icon: "alert" as IconName },
  }[tone];
  return (
    <div
      className="rounded-[13px] border p-3.5"
      style={{
        borderColor: `color-mix(in srgb, ${map.color} 30%, transparent)`,
        background: `color-mix(in srgb, ${map.color} 9%, transparent)`,
      }}
    >
      <p className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: map.color }}>
        <Icon name={map.icon} size={14} />
        {title}
      </p>
      {children && <div className="mt-1.5 text-[12px] leading-relaxed text-[var(--muted)]">{children}</div>}
    </div>
  );
}
