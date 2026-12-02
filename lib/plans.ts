export const PLAN = {
  STARTER: { name: "Starter", priceCents: 2900, seats: 3 },
  GROWTH: { name: "Growth", priceCents: 7900, seats: 10 },
  SCALE: { name: "Scale", priceCents: 14900, seats: 30 },
  ENTERPRISE: { name: "Enterprise", priceCents: 0, seats: 100 },
} as const;

export type PlanId = keyof typeof PLAN;
