import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { payments } from "@/lib/db/schema";
import { parseJson, requireStudent, route } from "@/lib/http";

/** Browser reports a failed/cancelled checkout. Only affects the caller's own unpaid order. */
export const POST = route(async (req) => {
  const s = await requireStudent();
  const { orderId, reason } = await parseJson(req, z.object({ orderId: z.string().max(60), reason: z.string().max(200).default("Cancelled") }));
  await db
    .update(payments)
    .set({ status: "failed", failureReason: reason, updatedAt: new Date() })
    .where(and(eq(payments.providerOrderId, orderId), eq(payments.userId, s.user.id), eq(payments.status, "created")));
  return NextResponse.json({ ok: true });
});
