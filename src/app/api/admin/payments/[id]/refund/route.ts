import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJson, requireAdmin, route } from "@/lib/http";
import { refundPayment } from "@/lib/payments/service";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const a = await requireAdmin("payments.refund");
  const { id } = await params;
  const body = await parseJson(req, z.object({ amountPaise: z.number().int().positive(), reason: z.string().trim().min(5).max(500) }));
  const r = await refundPayment(a.user.id, id, body.amountPaise, body.reason);
  return NextResponse.json({ refund: r });
});
