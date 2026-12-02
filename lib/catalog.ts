import { PLAN } from "@/lib/plans";

export const INDUSTRIES = [
  {
    slug: "construction",
    name: "Construction",
    tagline: "Groundworks, structures and site delivery",
    categories: ["New build", "Extensions", "Concrete works", "Structural repairs", "Site preparation"],
    accent: "#E0B15F",
  },
  {
    slug: "plumbing",
    name: "Plumbing",
    tagline: "Emergency call-outs and installed systems",
    categories: ["Emergency repairs", "Geyser installation", "Drain cleaning", "Borehole plumbing", "Bathroom refit"],
    accent: "#7FB2F0",
  },
  {
    slug: "electrical",
    name: "Electrical services",
    tagline: "Compliance, wiring and solar",
    categories: ["Certification", "Rewiring", "Solar PV", "Inverter install", "Fault finding"],
    accent: "#F2C14E",
  },
  {
    slug: "roofing",
    name: "Roofing",
    tagline: "Sheets, tiles and waterproofing",
    categories: ["New roof", "Re-roofing", "Leak repair", "Waterproofing", "Gutters"],
    accent: "#C48A5F",
  },
  {
    slug: "painting",
    name: "Painting",
    tagline: "Interior, exterior and specialised finishes",
    categories: ["Interior", "Exterior", "Spray finishing", "Decorative", "Industrial coating"],
    accent: "#B99CE8",
  },
  {
    slug: "hvac",
    name: "HVAC",
    tagline: "Cooling, heating and ventilation",
    categories: ["Split units", "Ducted systems", "Servicing", "Commercial chiller", "Ventilation"],
    accent: "#79C7C0",
  },
  {
    slug: "cleaning",
    name: "Cleaning",
    tagline: "Contract and deep cleaning",
    categories: ["Deep clean", "Contract cleaning", "Post-construction", "Carpet care", "Window cleaning"],
    accent: "#8FCF9B",
  },
  {
    slug: "landscaping",
    name: "Landscaping",
    tagline: "Design, build and maintain",
    categories: ["Garden design", "Irrigation", "Paving", "Tree work", "Maintenance"],
    accent: "#9BC36B",
  },
  {
    slug: "property-maintenance",
    name: "Property maintenance",
    tagline: "Multi-site facilities and repairs",
    categories: ["Handyman", "Preventive maintenance", "Turnarounds", "Compliance", "Emergency"],
    accent: "#E09A8A",
  },
  {
    slug: "renovation",
    name: "Renovation",
    tagline: "Full-home and commercial refits",
    categories: ["Kitchen", "Bathroom", "Full house", "Commercial refit", "Heritage"],
    accent: "#D9A6C7",
  },
  {
    slug: "general-services",
    name: "General services",
    tagline: "Any trade, one workflow",
    categories: ["Consultation", "Installation", "Repair", "Maintenance", "Project"],
    accent: "#B7B9C9",
  },
  {
    slug: "other",
    name: "Other service industries",
    tagline: "Configure your own categories",
    categories: ["Service", "Installation", "Maintenance", "Project"],
    accent: "#9A9A96",
  },
] as const;

export function industryPreset(slug: string) {
  return INDUSTRIES.find((i) => i.slug === slug) ?? INDUSTRIES[0];
}

export function industryName(slug: string) {
  return industryPreset(slug).name;
}

export const LEAD_STAGES = [
  { value: "NEW", label: "New", probability: 10 },
  { value: "CONTACTED", label: "Contacted", probability: 25 },
  { value: "QUALIFIED", label: "Qualified", probability: 45 },
  { value: "PROPOSAL", label: "Proposal", probability: 65 },
  { value: "NEGOTIATION", label: "Negotiation", probability: 80 },
  { value: "WON", label: "Won", probability: 100 },
  { value: "LOST", label: "Lost", probability: 0 },
] as const;

export type LeadStage = (typeof LEAD_STAGES)[number]["value"];

export function stageMeta(stage: string) {
  return LEAD_STAGES.find((s) => s.value === stage) ?? LEAD_STAGES[0];
}

export const JOB_STATUSES = ["SCHEDULED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;

export const PLANS = [
  {
    id: "STARTER",
    name: PLAN.STARTER.name,
    priceCents: PLAN.STARTER.priceCents,
    currency: "USD",
    seats: PLAN.STARTER.seats,
    tagline: "For sole traders getting organised",
    features: ["CRM & pipeline", "Quotations & invoices", "1 currency", "Basic reports", "Email support"],
  },
  {
    id: "GROWTH",
    name: PLAN.GROWTH.name,
    priceCents: PLAN.GROWTH.priceCents,
    currency: "USD",
    seats: PLAN.GROWTH.seats,
    popular: true,
    tagline: "For contractors running crews",
    features: [
      "Everything in Starter",
      "Jobs, projects & scheduling",
      "Multi-currency & mobile money",
      "AI assistant",
      "Automations",
      "Up to 10 seats",
    ],
  },
  {
    id: "SCALE",
    name: PLAN.SCALE.name,
    priceCents: PLAN.SCALE.priceCents,
    currency: "USD",
    seats: PLAN.SCALE.seats,
    tagline: "For multi-team operations",
    features: [
      "Everything in Growth",
      "Inventory & purchase orders",
      "Job profitability",
      "Advanced reporting",
      "Role-based permissions",
      "30 seats",
    ],
  },
  {
    id: "ENTERPRISE",
    name: PLAN.ENTERPRISE.name,
    priceCents: PLAN.ENTERPRISE.priceCents,
    currency: "USD",
    seats: PLAN.ENTERPRISE.seats,
    tagline: "For groups and franchises",
    features: [
      "Everything in Scale",
      "Multiple branches",
      "Custom workflows",
      "Dedicated onboarding",
      "SLA support",
    ],
  },
] as const;

export function planMeta(plan: string) {
  return PLANS.find((p) => p.id === plan) ?? PLANS[0];
}
