import { desc, eq, sql } from "drizzle-orm";
import { ActionForm } from "@/components/admin/ActionForm";
import { Badge, Card, fmtDate, Input, PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { roles, studentProfiles, userRoles, users } from "@/lib/db/schema";

export const metadata = { title: "Students" };

export default async function Students() {
  const s = await adminPage("students.read");
  const rows = await db
    .select({ u: users, name: studentProfiles.fullName, apps: sql<number>`(select count(*) from applications a where a.user_id = ${users.id})::int` })
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
    .where(eq(roles.key, "student"))
    .orderBy(desc(users.createdAt))
    .limit(200);
  return (
    <>
      <PageHeader title="Students" description="Personal details are shown on a need-to-know basis; viewing is audited." />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-5 py-3">Student</th><th className="px-5 py-3">Verified</th><th className="px-5 py-3">Apps</th><th className="px-5 py-3">Joined</th><th className="px-5 py-3">Status</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ u, name, apps }) => (
              <tr key={u.id} className="align-top">
                <td className="px-5 py-3">{name ?? "—"}<p className="text-muted">{u.email}</p></td>
                <td className="px-5 py-3">{u.emailVerifiedAt ? <Badge tone="green">email</Badge> : <Badge>email</Badge>} {u.phoneVerifiedAt ? <Badge tone="green">mobile</Badge> : <Badge>mobile</Badge>}</td>
                <td className="px-5 py-3">{apps}</td>
                <td className="px-5 py-3 text-muted">{fmtDate(u.createdAt)}</td>
                <td className="px-5 py-3">
                  <Badge tone={u.status === "active" ? "green" : "red"}>{u.status}</Badge>
                  {s.permissions.has("students.manage") && (
                    <ActionForm action={`/api/admin/students/${u.id}/status`} submit={u.status === "active" ? "Suspend" : "Reactivate"} className="mt-2 flex gap-1" transform={(f) => ({ status: u.status === "active" ? "suspended" : "active", reason: f.reason })}>
                      <Input name="reason" placeholder="Reason" required minLength={5} className="w-36" />
                    </ActionForm>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
