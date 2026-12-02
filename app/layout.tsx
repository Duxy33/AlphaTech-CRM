import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://127.0.0.1:3000"),
  title: {
    default: "AlphaTech Contractor CRM — Run the whole job, end to end",
    template: "%s · AlphaTech Contractor CRM",
  },
  description:
    "AlphaTech Contractor CRM is a multi-industry, AI-assisted business platform for contractors: leads, pipeline, jobs, quotations, multi-currency invoicing, mobile money payments and profitability.",
  keywords: [
    "contractor CRM",
    "Zimbabwe CRM",
    "construction management software",
    "quotation software",
    "multi-currency invoicing",
    "EcoCash payments",
    "job management",
  ],
  openGraph: {
    title: "AlphaTech Contractor CRM",
    description:
      "From enquiry to paid invoice. A premium contractor business platform built for Zimbabwe and beyond.",
    type: "website",
    siteName: "AlphaTech Contractor CRM",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0a0b0e",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const theme = jar.get("at_theme")?.value === "light" ? "light" : "dark";

  return (
    <html lang="en" data-theme={theme} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&display=swap"
        />
      </head>
      <body>
        <div className="atmosphere" aria-hidden />
        {children}
      </body>
    </html>
  );
}
