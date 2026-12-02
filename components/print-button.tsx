"use client";

import { Icon } from "@/components/icons";

export function PrintButton({ label = "Print / save PDF" }: { label?: string }) {
  return (
    <button type="button" className="btn btn-sm no-print" onClick={() => window.print()}>
      <Icon name="download" size={13} /> {label}
    </button>
  );
}
