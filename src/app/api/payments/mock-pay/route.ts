import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { payments } from "@/lib/db/schema";
import { HttpError, notFound, parseJson, requireStudent, route } from "@/lib/http";
import { mockGateway } from "@/lib/payments/provider";

/**
 * DEVELOPMENT ONLY. Stands in for the gateway's hosted popup: returns the
 * payment id + signature the gateway would give the browser. Disabled unless
 * PAYMENTS_PROVIDER=mock, which is itself refused in production.
 */
export const POST = route(async (req) => {
  const gw = mockGateway();
  if (!gw || process.env.NODE_ENV === "production") throw new HttpError(404, "Not found");
  const s = await requireStudent();
  const { orderId } = await parseJson(req, z.object({ orderId: z.string().max(60) }));
  const [pay] = await db.select().from(payments).where(and(eq(payments.providerOrderId, orderId), eq(payments.userId, s.user.id)));
  if (!pay) throw notFound("Order not found");
  return NextResponse.json({ ...gw.simulatePay(orderId, pay.amountPaise), orderId });
});
