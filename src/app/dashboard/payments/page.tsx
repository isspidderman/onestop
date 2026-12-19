import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Badge, Card, EmptyState, fmtDateTime, inr, PageHeader } from "@/components/ui";
import { studentPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { applications, payments, receipts, refunds, universities } from "@/lib/db/schema";

export const metadata = { title: "Payments" };

export default async function Payments() {
  const s = await studentPage();
  const rows = await db
    .select({ p: payments, app: applications.reference, uni: universities.name, receiptId: receipts.id })
    .from(payments)
    .innerJoin(applications, eq(applications.id, payments.applicationId))
    .innerJoin(universities, eq(universities.id, applications.universityId))
    .leftJoin(receipts, eq(receipts.paymentId, payments.id))
    .where(eq(payments.userId, s.user.id))
    .orderBy(desc(payments.createdAt));
  const refundRows = rows.length ? await db.select().from(refunds) : [];
  return (
    <>
      <PageHeader title="Payments" description="OneStop service fees only. University application fees are paid directly to universities and do not appear here." />
      {rows.length === 0 ? (
        <EmptyState title="No payments yet" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line bg-slate-50 text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-5 py-3">Date</th><th className="px-5 py-3">Application</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Status</th><th className="px-5 py-3"></th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ p, app, uni, receiptId }) => {
                const rf = refundRows.filter((r) => r.paymentId === p.id);
                return (
                  <tr key={p.id}>
                    <td className="px-5 py-3">{fmtDateTime(p.createdAt)}</td>
                    <td className="px-5 py-3"><p>{uni}</p><p className="font-mono text-xs text-muted">{app}</p></td>
                    <td className="px-5 py-3">{inr(p.amountPaise)}{rf.length > 0 && <p className="text-xs text-muted">Refunded {inr(rf.reduce((a, r) => a + r.amountPaise, 0))}</p>}</td>
                    <td className="px-5 py-3"><Badge tone={p.status === "paid" ? "green" : p.status === "failed" ? "red" : p.status === "created" ? "amber" : "blue"}>{p.status === "created" ? "Not completed" : p.status.replace("_", " ")}</Badge>{p.provider === "mock" && <Badge tone="violet" className="ml-1">Test</Badge>}</td>
                    <td className="px-5 py-3 text-right">{receiptId && <Link href={`/dashboard/receipts/${receiptId}`} className="text-brand-700">Receipt</Link>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
