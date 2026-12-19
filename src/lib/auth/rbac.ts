/** Granular permissions. Roles map to sets of these in the DB (seeded below). */
export const PERMISSIONS = {
  "students.read": "View student accounts",
  "students.manage": "Suspend or reactivate student accounts",
  "universities.manage": "Create and edit universities and programmes",
  "universities.verify": "Mark university information as verified",
  "forms.edit": "Create and edit draft form versions",
  "forms.publish": "Publish and archive form versions",
  "applications.read": "View applications",
  "applications.update_status": "Record university-confirmed status changes",
  "payments.read": "View payments and revenue",
  "payments.refund": "Issue refunds",
  "support.manage": "Handle support tickets",
  "audit.read": "View security and audit logs",
  "admins.manage": "Grant and revoke admin roles",
  "integrations.manage": "Manage university integrations",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  student: [],
  university_staff: [],
  support_admin: ["students.read", "applications.read", "support.manage"],
  content_admin: ["universities.manage", "forms.edit", "applications.read"],
  publisher_admin: ["universities.manage", "universities.verify", "forms.edit", "forms.publish", "applications.read"],
  finance_admin: ["payments.read", "payments.refund", "applications.read"],
  super_admin: Object.keys(PERMISSIONS) as Permission[],
};

export const ADMIN_ROLES = ["support_admin", "content_admin", "publisher_admin", "finance_admin", "super_admin"];

export function permissionsFor(roleKeys: string[]): Set<Permission> {
  const out = new Set<Permission>();
  for (const k of roleKeys) for (const p of ROLE_PERMISSIONS[k] ?? []) out.add(p);
  return out;
}

export const isAdminRole = (k: string) => ADMIN_ROLES.includes(k);
