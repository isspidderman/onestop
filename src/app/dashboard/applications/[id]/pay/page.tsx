import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Checkout } from "@/components/payments/Checkout";
import { Card, inr, PageHeader } from "@/components/ui";
import { getOwnedApplication } from "@/lib/applications/service";
import { studentPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { products, programmes, universities } from "@/lib/db/schema";
import { HttpError } from "@/lib/http";

export const metadata = { title: "Pay OneStop fee" };

export default async function Pay({ params }: { params: Promise<{ id: string }> }) {
  const s = await studentPage();
  const { id } = await params;
  let app;
  try {
    app = await getOwnedApplication(s.user.id, id);
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  if (app.status !== "payment_pending") redirect(`/dashboard/applications/${id}`);
  const [[fee], [uni], [prog]] = await Promise.all([
    db.select().from(products).where(and(eq(products.key, "platform_fee"), eq(products.active, true))),
    db.select().from(universities).where(eq(universities.id, app.universityId)),
    db.select().from(programmes).where(eq(programmes.id, app.programmeId)),
  ]);
  const mock = (process.env.PAYMENTS_PROVIDER ?? "mock") !== "razorpay";
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/dashboard/applications/${id}`} className="text-sm text-muted hover:text-ink">← Back to application</Link>
      <div className="mt-3"><PageHeader title="OneStop checkout" description={`${uni.name} · ${prog.name} · ${app.reference}`} /></div>
      <Card className="p-6">
        <h2 className="font-semibold">Fee breakdown</h2>
        <dl className="mt-4 divide-y divide-line text-sm">
          <div className="flex justify-between py-3"><dt>OneStop platform service fee</dt><dd className="font-medium">{inr(fee.pricePaise)}</dd></div>
          <div className="flex justify-between py-3"><dt>University application fee{prog.universityFeeInr != null ? ` (₹${prog.universityFeeInr.toLocaleString("en-IN")})` : ""}</dt><dd className="text-muted">Paid separately to the university</dd></div>
          <div className="flex justify-between py-3 text-base"><dt className="font-semibold">Total payable now</dt><dd className="font-semibold">{inr(fee.pricePaise)}</dd></div>
        </dl>
        <div className="mt-6"><Checkout applicationId={id} mock={mock} /></div>
        <p className="mt-4 text-xs text-muted">Payments are processed by {mock ? "a simulated test gateway (no real money moves)" : "Razorpay"}. OneStop never sees your card or UPI details. You will not be charged twice: a duplicate payment is refunded automatically.</p>
      </Card>
    </div>
  );
}
