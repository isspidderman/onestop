import { count, eq, sql } from "drizzle-orm";
import { Alert, Card, CardHeader, inr, PageHeader, Stat } from "@/components/ui";
import { STATUS_LABEL, type AppStatus } from "@/lib/applications/status";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { applications, payments, refunds, universities, users, userRoles, roles } from "@/lib/db/schema";

export const metadata = { title: "Admin" };

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const s = await adminPage();
  const sp = await searchParams;
  const canFinance = s.permissions.has("payments.read");
  const [[students], [unis], byStatus] = await Promise.all([
    db.select({ n: count() }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).where(eq(roles.key, "student")),
    db.select({ n: count() }).from(universities),
    db.select({ status: applications.status, n: count() }).from(applications).groupBy(applications.status),
  ]);
  const revenue = canFinance
    ? (
        await db.execute<{ gross: number; refunded: number; paid_count: number; month: string | null }>(sql`
          select coalesce(sum(p.amount_paise) filter (where p.status in ('paid','partially_refunded','refunded') and p.provider <> 'mock'), 0)::int as gross,
                 coalesce((select sum(r.amount_paise) from ${refunds} r join ${payments} p2 on p2.id = r.payment_id where r.status <> 'failed' and p2.provider <> 'mock'), 0)::int as refunded,
                 count(*) filter (where p.status in ('paid','partially_refunded') and p.provider <> 'mock')::int as paid_count,
                 null as month
          from ${payments} p`)
      ).rows[0]
    : null;
  const testPaid = canFinance ? (await db.select({ n: count() }).from(payments).where(sql`${payments.provider} = 'mock' and ${payments.status} = 'paid'`))[0].n : 0;
  const total = byStatus.reduce((a, b) => a + b.n, 0);
  const [{ n: userCount }] = await db.select({ n: count() }).from(users);
  return (
    <>
      <PageHeader title="Platform overview" description="Live statistics. Revenue excludes test-mode payments and university fees." />
      {sp.denied && <div className="mb-4"><Alert tone="amber">You don&apos;t have permission for that page.</Alert></div>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={students.n} hint={`${userCount} accounts in total`} />
        <Stat label="Applications" value={total} />
        <Stat label="Universities listed" value={unis.n} />
        {revenue && <Stat label="Net platform revenue" value={inr(revenue.gross - revenue.refunded)} hint={`${revenue.paid_count} paid apps · ${inr(revenue.refunded)} refunded${testPaid ? ` · ${testPaid} test payments excluded` : ""}`} />}
      </div>
      <Card className="mt-6">
        <CardHeader title="Applications by status" />
        <ul className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(STATUS_LABEL) as AppStatus[]).map((st) => (
            <li key={st} className="flex justify-between bg-white px-5 py-3 text-sm"><span className="text-muted">{STATUS_LABEL[st]}</span><span className="font-medium">{byStatus.find((b) => b.status === st)?.n ?? 0}</span></li>
          ))}
        </ul>
      </Card>
      {revenue && (
        <p className="mt-4 text-xs text-muted">Gross collections are before gateway charges and applicable taxes. University application fees are never collected by OneStop.</p>
      )}
    </>
  );
}
