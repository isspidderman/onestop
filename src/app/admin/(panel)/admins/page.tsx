import { eq, inArray } from "drizzle-orm";
import { ActionForm } from "@/components/admin/ActionForm";
import { Badge, Card, CardHeader, Field, Input, PageHeader, Select } from "@/components/ui";
import { ADMIN_ROLES, ROLE_PERMISSIONS } from "@/lib/auth/rbac";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { roles, userRoles, users } from "@/lib/db/schema";

export const metadata = { title: "Admin roles" };

export default async function Admins() {
  await adminPage("admins.manage");
  const rows = await db.select({ email: users.email, mfa: users.mfaEnabledAt, role: roles.key }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).innerJoin(users, eq(users.id, userRoles.userId)).where(inArray(roles.key, ADMIN_ROLES));
  return (
    <>
      <PageHeader title="Admin roles & permissions" description="Granting or revoking a role signs the user out everywhere. Every admin must use MFA." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Current admins" />
          <ul className="divide-y divide-line text-sm">{rows.map((r, i) => <li key={i} className="flex justify-between px-5 py-2"><span>{r.email}</span><span className="flex gap-1"><Badge tone="blue">{r.role}</Badge>{r.mfa ? <Badge tone="green">MFA</Badge> : <Badge tone="red">no MFA</Badge>}</span></li>)}</ul>
          <div className="border-t border-line p-5">
            <ActionForm action="/api/admin/admins" submit="Apply">
              <Field label="User email" htmlFor="e"><Input id="e" name="email" type="email" required /></Field>
              <div className="grid grid-cols-2 gap-3"><Select name="role">{ADMIN_ROLES.map((r) => <option key={r}>{r}</option>)}</Select><Select name="action"><option value="grant">Grant</option><option value="revoke">Revoke</option></Select></div>
            </ActionForm>
          </div>
        </Card>
        <Card>
          <CardHeader title="Role permissions" />
          <ul className="divide-y divide-line text-sm">{ADMIN_ROLES.map((r) => <li key={r} className="px-5 py-3"><p className="font-medium">{r}</p><p className="text-xs text-muted">{ROLE_PERMISSIONS[r].join(", ")}</p></li>)}</ul>
        </Card>
      </div>
    </>
  );
}
