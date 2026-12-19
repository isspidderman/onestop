import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/applications/PrintButton";
import { Card, fmtDateTime, inr } from "@/components/ui";
import { studentPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { payments, receipts } from "@/lib/db/schema";

type Data = { applicationReference: string; university: string; programme: string; lines: { description: string; amountPaise: number | null; note?: string }[]; totalPaise: number; providerPaymentId: string; paidAt: string; provider: string };

export default async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const s = await studentPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [r] = await db.select({ r: receipts, p: payments }).from(receipts).innerJoin(payments, eq(payments.id, receipts.paymentId)).where(and(eq(receipts.id, id), eq(payments.userId, s.user.id)));
  if (!r) notFound();
  const d = r.r.data as Data;
  return (
    <div className="mx-auto max-w-2xl">
      <div className="no-print mb-4 flex justify-end"><PrintButton /></div>
      <Card className="p-8">
        <div className="flex justify-between border-b border-line pb-4">
          <div><p className="text-lg font-semibold">OneStop</p><p className="text-sm text-muted">Payment receipt</p></div>
          <div className="text-right text-sm"><p className="font-mono">{r.r.receiptNumber}</p><p className="text-muted">{fmtDateTime(d.paidAt)}</p></div>
        </div>
        {d.provider === "mock" && <p className="mt-4 rounded bg-violet-50 p-2 text-center text-xs font-medium text-violet-800">TEST MODE — simulated payment, no money was collected</p>}
        <dl className="mt-6 space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Application</dt><dd className="font-mono">{d.applicationReference}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">University</dt><dd>{d.university}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Programme</dt><dd>{d.programme}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Gateway payment ID</dt><dd className="font-mono text-xs">{d.providerPaymentId}</dd></div>
        </dl>
        <table className="mt-6 w-full text-sm">
          <tbody className="divide-y divide-line border-y border-line">
            {d.lines.map((l) => <tr key={l.description}><td className="py-2">{l.description}</td><td className="py-2 text-right">{l.amountPaise === null ? <span className="text-muted">{l.note}</span> : inr(l.amountPaise)}</td></tr>)}
          </tbody>
          <tfoot><tr><td className="pt-3 font-semibold">Total paid to OneStop</td><td className="pt-3 text-right font-semibold">{inr(d.totalPaise)}</td></tr></tfoot>
        </table>
        <p className="mt-6 text-xs text-muted">Payment status: {r.p.status.replace("_", " ")}. This receipt covers the OneStop platform service only.</p>
      </Card>
    </div>
  );
}
