import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { StatusBadge } from "@/components/applications/StatusBadge";
import { Card, fmtDateTime, PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { applications, programmes, universities, users } from "@/lib/db/schema";

export const metadata = { title: "Applications" };

export default async function Apps() {
  await adminPage("applications.read");
  const rows = await db
    .select({ a: applications, uni: universities.name, prog: programmes.name, email: users.email })
    .from(applications)
    .innerJoin(universities, eq(universities.id, applications.universityId))
    .innerJoin(programmes, eq(programmes.id, applications.programmeId))
    .innerJoin(users, eq(users.id, applications.userId))
    .orderBy(desc(applications.updatedAt))
    .limit(200);
  return (
    <>
      <PageHeader title="Applications" description="Most recent 200." />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-5 py-3">Reference</th><th className="px-5 py-3">Student</th><th className="px-5 py-3">University / programme</th><th className="px-5 py-3">Progress</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Updated</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ a, uni, prog, email }) => (
              <tr key={a.id}>
                <td className="px-5 py-3"><Link href={`/admin/applications/${a.id}`} className="font-mono text-xs hover:text-brand-700">{a.reference}</Link></td>
                <td className="px-5 py-3">{email}</td>
                <td className="px-5 py-3">{uni}<p className="text-muted">{prog}</p></td>
                <td className="px-5 py-3">{a.completionPercent}%</td>
                <td className="px-5 py-3"><StatusBadge status={a.status} /></td>
                <td className="px-5 py-3 text-muted">{fmtDateTime(a.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
