import type { IconName } from "@/components/icons";
import type { Permission } from "@/lib/rbac";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  permission?: Permission;
  badge?: "leads" | "invoices" | "inbox";
};

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [
      { href: "/app/dashboard", label: "Dashboard", icon: "home" },
      { href: "/app/ai-assistant", label: "AI assistant", icon: "sparkles", permission: "ai.use" },
    ],
  },
  {
    label: "Customers",
    items: [
      { href: "/app/leads", label: "Leads", icon: "target", permission: "crm.view", badge: "leads" },
      { href: "/app/pipeline", label: "Pipeline", icon: "funnel", permission: "crm.view" },
      { href: "/app/customers", label: "Customers", icon: "users", permission: "crm.view" },
      { href: "/app/inbox", label: "Inbox", icon: "inbox", permission: "crm.view", badge: "inbox" },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/app/jobs", label: "Jobs", icon: "briefcase", permission: "ops.view" },
      { href: "/app/projects", label: "Projects", icon: "layers", permission: "ops.view" },
      { href: "/app/calendar", label: "Calendar", icon: "calendar", permission: "ops.view" },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/app/quotations", label: "Quotations", icon: "file", permission: "finance.view" },
      { href: "/app/invoices", label: "Invoices", icon: "receipt", permission: "finance.view", badge: "invoices" },
      { href: "/app/payments", label: "Payments", icon: "wallet", permission: "finance.view" },
      { href: "/app/expenses", label: "Expenses", icon: "chart", permission: "finance.view" },
    ],
  },
  {
    label: "Business",
    items: [
      { href: "/app/inventory", label: "Inventory", icon: "box", permission: "ops.view" },
      { href: "/app/employees", label: "Employees", icon: "users", permission: "team.view" },
      { href: "/app/reviews", label: "Reviews", icon: "star", permission: "crm.view" },
      { href: "/app/automations", label: "Automations", icon: "zap", permission: "automation.manage" },
      { href: "/app/reports", label: "Reports", icon: "pie", permission: "reports.view" },
      { href: "/app/settings", label: "Settings", icon: "settings", permission: "settings.manage" },
    ],
  },
];
