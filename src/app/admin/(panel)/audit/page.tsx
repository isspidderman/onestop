import { desc, eq, like } from "drizzle-orm";
import { Card, fmtDateTime, PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { auditLogs, users } from "@/lib/db/schema";

export const metadata = { title: "Security logs" };

export default async function Audit({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  await adminPage("audit.read");
  const sp = await searchParams;
  const filter = sp.action && /^[a-z_.]+$/.test(sp.action) ? like(auditLogs.action, `${sp.action}%`) : undefined;
  const rows = await db.select({ l: auditLogs, email: users.email }).from(auditLogs).leftJoin(users, eq(users.id, auditLogs.actorUserId)).where(filter).orderBy(desc(auditLogs.createdAt)).limit(300);
  return (
    <>
      <PageHeader title="Security & audit logs" description="Append-only. Filter by action prefix, e.g. auth., payment., form., admin." />
      <form className="mb-4 flex gap-2"><input name="action" defaultValue={sp.action} placeholder="auth.login_failed" className="rounded-lg border border-line px-3 py-2 text-sm" /><button className="rounded-lg bg-navy-900 px-3 py-2 text-sm text-white">Filter</button></form>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-2">Time</th><th className="px-4 py-2">Action</th><th className="px-4 py-2">Actor</th><th className="px-4 py-2">Entity</th><th className="px-4 py-2">IP</th><th className="px-4 py-2">Details</th></tr></thead>
          <tbody className="divide-y divide-line font-mono text-xs">
            {rows.map(({ l, email }) => (
              <tr key={l.id}><td className="px-4 py-2 whitespace-nowrap">{fmtDateTime(l.createdAt)}</td><td className="px-4 py-2">{l.action}</td><td className="px-4 py-2">{email ?? "system"}</td><td className="px-4 py-2">{l.entityType}:{l.entityId?.slice(0, 8)}</td><td className="px-4 py-2">{l.ip ?? ""}</td><td className="max-w-72 truncate px-4 py-2">{JSON.stringify(l.metadata)}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
