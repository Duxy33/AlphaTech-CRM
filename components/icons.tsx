import type { SVGProps } from "react";

const paths: Record<string, React.ReactNode> = {
  home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9.5 21v-6h5v6" /></>,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M2.8 20c.6-3.4 3.1-5.3 6.2-5.3s5.6 1.9 6.2 5.3" /><path d="M16.5 5.4a3 3 0 0 1 0 5.6" /><path d="M18 14.9c2.1.5 3.4 2.3 3.8 5.1" /></>,
  funnel: <><path d="M3 5h18l-7 8v6l-4 2v-8Z" /></>,
  inbox: <><path d="M3 13.5 5.5 4h13L21 13.5" /><path d="M3 13.5h5l1.5 2.5h5L16 13.5h5V20H3Z" /></>,
  briefcase: <><rect x="3" y="7.5" width="18" height="13" rx="2.5" /><path d="M9 7.5V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5v2" /><path d="M3 12.5h18" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12.5 9 5 9-5" /><path d="m3 16.5 9 5 9-5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  file: <><path d="M6 3h8l4 4v14H6Z" /><path d="M14 3v4h4" /><path d="M9 12h6M9 16h6" /></>,
  receipt: <><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2Z" /><path d="M9 8h6M9 12h6" /></>,
  wallet: <><rect x="3" y="6" width="18" height="14" rx="3" /><path d="M3 10h18" /><circle cx="17" cy="15" r="1.2" /></>,
  box: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></>,
  sparkles: <><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" /><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z" /></>,
  zap: <><path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5Z" /></>,
  star: <><path d="m12 3.5 2.7 5.6 6.1.9-4.4 4.3 1 6.2-5.4-2.9-5.4 2.9 1-6.2L3.2 10l6.1-.9Z" /></>,
  chart: <><path d="M4 20V4" /><path d="M4 20h16" /><path d="M8 16v-4M12.5 16V7M17 16v-6" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 14.5a7.6 7.6 0 0 0 0-5l1.7-1.3-1.9-3.3-2 .9a7.6 7.6 0 0 0-4.3-2.5L12.5 1h-3l-.4 2.3a7.6 7.6 0 0 0-4.3 2.5l-2-.9L.9 8.2l1.7 1.3a7.6 7.6 0 0 0 0 5L.9 15.8l1.9 3.3 2-.9a7.6 7.6 0 0 0 4.3 2.5l.4 2.3h3l.4-2.3a7.6 7.6 0 0 0 4.3-2.5l2 .9 1.9-3.3Z" /></>,
  shield: <><path d="M12 3 20 6v6c0 4.5-3.3 7.7-8 9-4.7-1.3-8-4.5-8-9V6Z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4 4" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  check: <><path d="m4 12.5 5 5L20 6" /></>,
  x: <><path d="M6 6l12 12M18 6 6 18" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z" /></>,
  logout: <><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4M6 12h9" /></>,
  bell: <><path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6Z" /><path d="M10.5 20a2 2 0 0 0 3 0" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" /></>,
  moon: <><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  alert: <><path d="M12 3.5 22 20H2Z" /><path d="M12 9.5v4.5M12 17h.01" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5V12l3.5 2" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  building: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2" /><path d="M10 21v-3h4v3" /></>,
  tag: <><path d="m3 11 8-8h9v9l-8 8Z" /><circle cx="16" cy="8" r="1.4" /></>,
  trash: <><path d="M4 7h16M9 7V5h6v2M6 7l1 14h10l1-14" /><path d="M10 11v6M14 11v6" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></>,
  phone: <><path d="M6 3h3l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4 5.2A2 2 0 0 1 6 3Z" /></>,
  pie: <><path d="M12 3a9 9 0 1 0 9 9h-9Z" /><path d="M12 3v9h9A9 9 0 0 0 12 3Z" /></>,
  flag: <><path d="M5 3v18" /><path d="M5 4h11l-1.5 4L16 12H5Z" /></>,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="0.8" /></>,
  chevron: <><path d="m9 6 6 6-6 6" /></>,
  download: <><path d="M12 4v11M7.5 11 12 15.5 16.5 11" /><path d="M4 19h16" /></>,
  refresh: <><path d="M20 11a8 8 0 1 0-2.3 6.4" /><path d="M20 4v7h-7" /></>,
};

export type IconName = keyof typeof paths;

export function Icon({
  name,
  size = 18,
  ...rest
}: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {paths[name] ?? paths.sparkles}
    </svg>
  );
}

export function Logo({ size = 28, withWordmark = true }: { size?: number; withWordmark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <linearGradient id="at-mark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E0B15F" />
            <stop offset="100%" stopColor="#B8832F" />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#at-mark)" opacity="0.16" />
        <rect x="1" y="1" width="30" height="30" rx="9" fill="none" stroke="url(#at-mark)" strokeWidth="1.2" />
        <path d="M10 23 16 8l6 15" fill="none" stroke="url(#at-mark)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12.4 18h7.2" stroke="url(#at-mark)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {withWordmark && (
        <span className="text-[15px] font-semibold tracking-[-0.01em]">
          Alpha<span style={{ color: "var(--accent)" }}>Tech</span>
        </span>
      )}
    </span>
  );
}
