import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJson, requireStudent, route } from "@/lib/http";
import { verifyCheckout } from "@/lib/payments/service";

const schema = z.object({
  orderId: z.string().max(60),
  paymentId: z.string().max(60),
  signature: z.string().regex(/^[0-9a-f]{64}$/),
});

export const POST = route(async (req) => {
  const s = await requireStudent();
  const body = await parseJson(req, schema);
  const r = await verifyCheckout(s.user.id, body);
  return NextResponse.json({ ok: true, alreadyProcessed: r.alreadyProcessed, duplicateRefunded: r.duplicate });
});
