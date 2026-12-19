import { desc, eq } from "drizzle-orm";
import { ActionForm } from "@/components/admin/ActionForm";
import { Badge, Card, fmtDateTime, inr, Input, PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { applications, payments, refunds, users } from "@/lib/db/schema";

export const metadata = { title: "Payments" };

export default async function PaymentsAdmin() {
  const s = await adminPage("payments.read");
  const rows = await db.select({ p: payments, ref: applications.reference, email: users.email }).from(payments).innerJoin(applications, eq(applications.id, payments.applicationId)).innerJoin(users, eq(users.id, payments.userId)).orderBy(desc(payments.createdAt)).limit(200);
  const rf = await db.select().from(refunds);
  return (
    <>
      <PageHeader title="Payments & refunds" description="Reconcile against the gateway dashboard daily. Test-mode payments are labelled." />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-3">Created</th><th className="px-4 py-3">Student / application</th><th className="px-4 py-3">Gateway IDs</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Refund</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ p, ref, email }) => {
              const refunded = rf.filter((r) => r.paymentId === p.id && r.status !== "failed").reduce((a, r) => a + r.amountPaise, 0);
              return (
                <tr key={p.id} className="align-top">
                  <td className="px-4 py-3 text-muted">{fmtDateTime(p.createdAt)}</td>
                  <td className="px-4 py-3">{email}<p className="font-mono text-xs text-muted">{ref}</p></td>
                  <td className="px-4 py-3 font-mono text-xs">{p.providerOrderId}<br />{p.providerPaymentId ?? "—"}</td>
                  <td className="px-4 py-3">{inr(p.amountPaise)}{refunded > 0 && <p className="text-xs text-muted">−{inr(refunded)} refunded</p>}</td>
                  <td className="px-4 py-3"><Badge tone={p.status === "paid" ? "green" : p.status === "failed" ? "red" : "neutral"}>{p.status}</Badge>{p.provider === "mock" && <Badge tone="violet" className="ml-1">test</Badge>}{p.failureReason && <p className="text-xs text-muted">{p.failureReason}</p>}</td>
                  <td className="px-4 py-3">
                    {s.permissions.has("payments.refund") && ["paid", "partially_refunded"].includes(p.status) && (
                      <ActionForm action={`/api/admin/payments/${p.id}/refund`} submit="Refund" confirmText="Confirm refund" className="flex flex-col gap-1" transform={(f) => ({ amountPaise: Math.round(Number(f.amount) * 100), reason: f.reason })}>
                        <Input name="amount" type="number" step="0.01" min="0.01" max={(p.amountPaise - refunded) / 100} defaultValue={(p.amountPaise - refunded) / 100} aria-label="Refund amount (₹)" className="w-28" />
                        <Input name="reason" placeholder="Reason" required minLength={5} className="w-40" />
                      </ActionForm>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </>
  );
}
