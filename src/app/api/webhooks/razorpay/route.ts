import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { handleWebhook } from "@/lib/payments/service";

/** Razorpay webhook. Authenticated by HMAC signature over the raw body, not by cookies. */
export const POST = route(async (req) => {
  const raw = await req.text();
  if (raw.length > 200_000) return NextResponse.json({ error: "Too large" }, { status: 413 });
  const r = await handleWebhook(raw, req.headers.get("x-razorpay-signature"), req.headers.get("x-razorpay-event-id"));
  return NextResponse.json({ ok: true, duplicate: r.duplicate });
});
