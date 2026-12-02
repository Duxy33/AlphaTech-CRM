import type { ReactNode } from "react";

export { Faq } from "@/components/marketing";

export function PageIntro({
  eyebrow,
  title,
  body,
  action,
}: {
  eyebrow: string;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-10 flex flex-wrap items-end justify-between gap-5">
      <div className="max-w-2xl">
        <p className="eyebrow mb-2.5">{eyebrow}</p>
        <h1 className="hero-title" style={{ fontSize: "clamp(2.2rem, 4.4vw, 3.4rem)" }}>
          {title}
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-[var(--muted)]">{body}</p>
      </div>
      {action}
    </header>
  );
}

export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-5 text-[13.5px] leading-relaxed text-[var(--muted)] [&_h2]:text-[16px] [&_h2]:font-medium [&_h2]:text-[var(--text)] [&_h3]:text-[13.5px] [&_h3]:font-medium [&_h3]:text-[var(--text)] [&_li]:my-1 [&_strong]:text-[var(--text)] [&_ul]:list-disc [&_ul]:pl-5">
      {children}
    </div>
  );
}
