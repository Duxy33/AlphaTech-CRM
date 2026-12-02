export type Role =
  | "OWNER"
  | "ADMIN"
  | "MANAGER"
  | "SALESPERSON"
  | "PROJECT_MANAGER"
  | "TECHNICIAN"
  | "ACCOUNTANT"
  | "EMPLOYEE";

export type Permission =
  | "crm.view"
  | "crm.manage"
  | "ops.view"
  | "ops.manage"
  | "finance.view"
  | "finance.quote"
  | "finance.manage"
  | "reports.view"
  | "team.view"
  | "team.manage"
  | "settings.manage"
  | "automation.manage"
  | "ai.use";

export const ROLES: { value: Role; label: string; hint: string }[] = [
  { value: "OWNER", label: "Business Owner", hint: "Full control of the business workspace" },
  { value: "ADMIN", label: "Administrator", hint: "Manage settings, team and all records" },
  { value: "MANAGER", label: "Manager", hint: "Run sales and operations, view finance" },
  { value: "SALESPERSON", label: "Salesperson", hint: "Leads, pipeline, quotations and customers" },
  { value: "PROJECT_MANAGER", label: "Project Manager", hint: "Jobs, projects, scheduling and teams" },
  { value: "TECHNICIAN", label: "Technician", hint: "Assigned jobs, tasks and site notes" },
  { value: "ACCOUNTANT", label: "Accountant", hint: "Invoices, payments, expenses and reports" },
  { value: "EMPLOYEE", label: "Employee", hint: "Read-only access to their work" },
];

const MATRIX: Record<Role, Permission[]> = {
  OWNER: [
    "crm.view", "crm.manage", "ops.view", "ops.manage", "finance.view", "finance.quote", "finance.manage",
    "reports.view", "team.view", "team.manage", "settings.manage", "automation.manage", "ai.use",
  ],
  ADMIN: [
    "crm.view", "crm.manage", "ops.view", "ops.manage", "finance.view", "finance.quote", "finance.manage",
    "reports.view", "team.view", "team.manage", "settings.manage", "automation.manage", "ai.use",
  ],
  MANAGER: [
    "crm.view", "crm.manage", "ops.view", "ops.manage", "finance.view", "finance.quote", "reports.view",
    "team.view", "automation.manage", "ai.use",
  ],
  SALESPERSON: ["crm.view", "crm.manage", "ops.view", "finance.view", "finance.quote", "reports.view", "team.view", "ai.use"],
  PROJECT_MANAGER: ["crm.view", "ops.view", "ops.manage", "team.view", "reports.view", "ai.use"],
  TECHNICIAN: ["ops.view", "team.view"],
  ACCOUNTANT: ["crm.view", "finance.view", "finance.quote", "finance.manage", "reports.view", "team.view", "ai.use"],
  EMPLOYEE: ["crm.view", "ops.view", "team.view"],
};

export function can(role: string, permission: Permission): boolean {
  const perms = MATRIX[role as Role];
  return Array.isArray(perms) && perms.includes(permission);
}

export function roleLabel(role: string) {
  return ROLES.find((r) => r.value === role)?.label ?? role;
}
