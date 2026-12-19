import "server-only";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "../db";
import { applications, payments, products, receipts, refunds, universities, programmes, webhookEvents } from "../db/schema";
import { getOwnedApplication, transition } from "../applications/service";
import { HttpError, notFound } from "../http";
import { audit } from "../security/audit";
import { notify } from "../notifications/service";
import { paymentProvider } from "./provider";

export const PLATFORM_FEE_KEY = "platform_fee";

async function activeProduct(key: string) {
  const [p] = await db.select().from(products).where(and(eq(products.key, key), eq(products.active, true)));
  if (!p) throw new HttpError(409, "This service is not available");
  return p;
}

/**
 * Create (or reuse) a checkout order for the ₹20 platform fee.
 * The amount comes only from the server-side product catalogue.
 */
export async function createCheckout(userId: string, appId: string) {
  const app = await getOwnedApplication(userId, appId);
  if (app.status !== "payment_pending") throw new HttpError(409, "This application is not awaiting payment");
  const product = await activeProduct(PLATFORM_FEE_KEY);
  const provider = paymentProvider();

  const paid = await db
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.applicationId, appId), eq(payments.productKey, product.key), inArray(payments.status, ["paid", "partially_refunded"])));
  if (paid.length) throw new HttpError(409, "The platform fee for this application is already paid");

  // Reuse a recent unpaid order instead of creating duplicates on double-click / refresh.
  const [open] = await db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.applicationId, appId),
        eq(payments.status, "created"),
        eq(payments.provider, provider.name),
        eq(payments.amountPaise, product.pricePaise),
        gt(payments.createdAt, new Date(Date.now() - 30 * 60e3)),
      ),
    )
    .orderBy(desc(payments.createdAt))
    .limit(1);
  if (open) return { paymentId: open.id, orderId: open.providerOrderId, amountPaise: open.amountPaise, provider: provider.name, keyId: provider.publicKey, reference: app.reference };

  const order = await provider.createOrder(product.pricePaise, app.reference, { application_id: appId, product: product.key });
  if (order.amountPaise !== product.pricePaise) throw new Error("Gateway returned a different amount");
  const [row] = await db
    .insert(payments)
    .values({ userId, applicationId: appId, productKey: product.key, amountPaise: product.pricePaise, provider: provider.name, providerOrderId: order.orderId })
    .returning();
  return { paymentId: row.id, orderId: row.providerOrderId, amountPaise: row.amountPaise, provider: provider.name, keyId: provider.publicKey, reference: app.reference };
}

/** Browser callback after checkout: verify signature AND re-check with the gateway. */
export async function verifyCheckout(userId: string, input: { orderId: string; paymentId: string; signature: string }) {
  const provider = paymentProvider();
  const [pay] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.provider, provider.name), eq(payments.providerOrderId, input.orderId), eq(payments.userId, userId)));
  if (!pay) throw notFound("Payment not found");
  if (!provider.verifyCheckoutSignature(input.orderId, input.paymentId, input.signature)) {
    await audit({ actorUserId: userId, action: "payment.signature_invalid", entityType: "payment", entityId: pay.id });
    throw new HttpError(400, "Payment verification failed");
  }
  const remote = await provider.fetchPayment(input.paymentId);
  if (remote.orderId !== input.orderId || remote.amountPaise !== pay.amountPaise || !["captured", "authorized"].includes(remote.status)) {
    await audit({ actorUserId: userId, action: "payment.mismatch", entityType: "payment", entityId: pay.id, metadata: { remote } });
    throw new HttpError(400, "Payment details did not match");
  }
  return markPaid(pay.id, input.paymentId, "checkout");
}

/**
 * Idempotent: called from the browser callback and from webhooks; whichever
 * arrives first wins, the other is a no-op. If a second, different payment
 * succeeds for an application that is already paid, it is refunded automatically.
 */
export async function markPaid(paymentRowId: string, providerPaymentId: string, source: "checkout" | "webhook") {
  const result = await db.transaction(async (tx) => {
    const [pay] = await tx.select().from(payments).where(eq(payments.id, paymentRowId)).for("update");
    if (!pay) throw notFound("Payment not found");
    if (pay.status === "paid" || pay.status === "partially_refunded" || pay.status === "refunded") {
      return { payment: pay, duplicate: false, alreadyProcessed: true };
    }
    await tx.select().from(applications).where(eq(applications.id, pay.applicationId)).for("update");
    const [other] = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.applicationId, pay.applicationId), eq(payments.productKey, pay.productKey), inArray(payments.status, ["paid", "partially_refunded"])));
    if (other) {
      await tx.update(payments).set({ providerPaymentId, status: "failed", failureReason: "duplicate_payment_refund_pending", updatedAt: new Date() }).where(eq(payments.id, pay.id));
      return { payment: pay, duplicate: true, alreadyProcessed: false };
    }
    const [updated] = await tx
      .update(payments)
      .set({ status: "paid", providerPaymentId, paidAt: new Date(), updatedAt: new Date() })
      .where(eq(payments.id, pay.id))
      .returning();
    const [app] = await tx.select().from(applications).where(eq(applications.id, pay.applicationId));
    const [uni] = await tx.select({ name: universities.name }).from(universities).where(eq(universities.id, app.universityId));
    const [prog] = await tx.select({ name: programmes.name }).from(programmes).where(eq(programmes.id, app.programmeId));
    const now = new Date();
    await tx.insert(receipts).values({
      paymentId: pay.id,
      receiptNumber: `OSR-${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}-${pay.id.slice(0, 8).toUpperCase()}`,
      data: {
        applicationReference: app.reference,
        university: uni.name,
        programme: prog.name,
        lines: [
          { description: "OneStop platform service fee", amountPaise: pay.amountPaise },
          { description: "University application fee", amountPaise: null, note: "Paid separately and directly to the university" },
        ],
        totalPaise: pay.amountPaise,
        provider: pay.provider,
        providerPaymentId,
        providerOrderId: pay.providerOrderId,
        paidAt: now.toISOString(),
      },
    });
    if (app.status === "payment_pending") {
      await transition(tx, app.id, "payment_successful", "system", { note: `Payment ${providerPaymentId} via ${source}` });
      await transition(tx, app.id, "awaiting_official_submission", "system");
    }
    await notify({ userId: pay.userId, kind: "payment", title: "Payment received", body: `We received ₹${pay.amountPaise / 100} for application ${app.reference}. Next: submit on the university's official portal.`, link: `/dashboard/applications/${app.id}`, email: true }, tx);
    await audit({ action: "payment.paid", entityType: "payment", entityId: pay.id, metadata: { source, providerPaymentId } }, tx);
    return { payment: updated, duplicate: false, alreadyProcessed: false };
  });

  if (result.duplicate) {
    // Money was captured twice: refund the second payment in full, outside the transaction.
    const provider = paymentProvider();
    const r = await provider.refund(providerPaymentId, result.payment.amountPaise, { reason: "duplicate_payment" });
    await db.update(payments).set({ status: "refunded", failureReason: "duplicate_payment_refunded", updatedAt: new Date() }).where(eq(payments.id, paymentRowId));
    await db.insert(refunds).values({
      paymentId: paymentRowId,
      amountPaise: result.payment.amountPaise,
      reason: "Automatic refund: duplicate payment",
      status: r.status,
      providerRefundId: r.refundId,
      requestedBy: result.payment.userId,
      processedAt: r.status === "processed" ? new Date() : null,
    });
    await audit({ action: "payment.duplicate_refunded", entityType: "payment", entityId: paymentRowId });
  }
  return result;
}

export async function markFailed(providerOrderId: string, reason: string) {
  const provider = paymentProvider();
  await db
    .update(payments)
    .set({ status: "failed", failureReason: reason.slice(0, 300), updatedAt: new Date() })
    .where(and(eq(payments.provider, provider.name), eq(payments.providerOrderId, providerOrderId), eq(payments.status, "created")));
}

/** Signed webhook handler (Razorpay format). Stores every event once (dedupe by event id). */
export async function handleWebhook(rawBody: string, signature: string | null, eventId: string | null) {
  const provider = paymentProvider();
  if (!provider.verifyWebhook(rawBody, signature)) throw new HttpError(401, "Invalid signature");
  const evt = JSON.parse(rawBody) as {
    event: string;
    payload: { payment?: { entity: { id: string; order_id: string; amount: number; error_description?: string } }; refund?: { entity: { id: string; status: string } } };
  };
  const id = eventId ?? `${evt.event}:${evt.payload.payment?.entity.id ?? evt.payload.refund?.entity.id}`;
  const inserted = await db.insert(webhookEvents).values({ provider: provider.name, eventId: id, type: evt.event, payload: evt }).onConflictDoNothing().returning({ id: webhookEvents.id });
  if (!inserted.length) return { duplicate: true };
  try {
    const pe = evt.payload.payment?.entity;
    if ((evt.event === "payment.captured" || evt.event === "order.paid") && pe) {
      const [pay] = await db.select().from(payments).where(and(eq(payments.provider, provider.name), eq(payments.providerOrderId, pe.order_id)));
      if (!pay) throw new Error("Unknown order");
      if (pe.amount !== pay.amountPaise) throw new Error("Amount mismatch");
      await markPaid(pay.id, pe.id, "webhook");
    } else if (evt.event === "payment.failed" && pe) {
      await markFailed(pe.order_id, pe.error_description ?? "Payment failed");
    } else if (evt.event === "refund.processed" && evt.payload.refund) {
      await db.update(refunds).set({ status: "processed", processedAt: new Date() }).where(eq(refunds.providerRefundId, evt.payload.refund.entity.id));
    }
    await db.update(webhookEvents).set({ processedAt: new Date() }).where(eq(webhookEvents.id, inserted[0].id));
  } catch (e) {
    await db.update(webhookEvents).set({ error: (e as Error).message.slice(0, 500) }).where(eq(webhookEvents.id, inserted[0].id));
    throw e;
  }
  return { duplicate: false };
}

/** Admin refund (full or partial). Never refunds more than was paid. */
export async function refundPayment(adminId: string, paymentId: string, amountPaise: number, reason: string) {
  const provider = paymentProvider();
  const prepared = await db.transaction(async (tx) => {
    const [pay] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!pay) throw notFound("Payment not found");
    if (!["paid", "partially_refunded"].includes(pay.status) || !pay.providerPaymentId) throw new HttpError(409, "Only paid payments can be refunded");
    const [{ total }] = await tx
      .select({ total: sql<number>`coalesce(sum(${refunds.amountPaise}), 0)::int` })
      .from(refunds)
      .where(and(eq(refunds.paymentId, paymentId), inArray(refunds.status, ["pending", "processed"])));
    if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > pay.amountPaise - total) {
      throw new HttpError(422, `Refund must be between ₹0.01 and ₹${(pay.amountPaise - total) / 100}`);
    }
    const [row] = await tx.insert(refunds).values({ paymentId, amountPaise, reason, requestedBy: adminId }).returning();
    const fully = total + amountPaise === pay.amountPaise;
    await tx.update(payments).set({ status: fully ? "refunded" : "partially_refunded", updatedAt: new Date() }).where(eq(payments.id, paymentId));
    await audit({ actorUserId: adminId, action: "payment.refund", entityType: "payment", entityId: paymentId, metadata: { amountPaise, reason } }, tx);
    return { pay, refund: row };
  });
  try {
    const r = await provider.refund(prepared.pay.providerPaymentId!, amountPaise, { reason });
    await db.update(refunds).set({ providerRefundId: r.refundId, status: r.status, processedAt: r.status === "processed" ? new Date() : null }).where(eq(refunds.id, prepared.refund.id));
    await notify({ userId: prepared.pay.userId, kind: "refund", title: "Refund initiated", body: `₹${amountPaise / 100} is being refunded to your original payment method.`, link: "/dashboard/payments", email: true });
    return { ...prepared.refund, status: r.status };
  } catch (e) {
    await db.update(refunds).set({ status: "failed" }).where(eq(refunds.id, prepared.refund.id));
    // Restore payment status so the refund can be retried.
    const [{ total }] = await db
      .select({ total: sql<number>`coalesce(sum(${refunds.amountPaise}), 0)::int` })
      .from(refunds)
      .where(and(eq(refunds.paymentId, paymentId), inArray(refunds.status, ["pending", "processed"])));
    await db.update(payments).set({ status: total === 0 ? "paid" : "partially_refunded" }).where(eq(payments.id, paymentId));
    throw new HttpError(502, `Refund failed at the gateway: ${(e as Error).message}`);
  }
}
