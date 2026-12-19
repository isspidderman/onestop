import { NextResponse } from "next/server";
import { HttpError, requireStudent, route } from "@/lib/http";
import { createCheckout } from "@/lib/payments/service";
import { rateLimit } from "@/lib/security/rate-limit";

/** The client sends nothing about the amount; it is decided server-side. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const s = await requireStudent();
  const lim = await rateLimit(`checkout:${s.user.id}`, 20, 600);
  if (!lim.ok) throw new HttpError(429, "Too many checkout attempts", lim.retryAfter);
  const { id } = await params;
  return NextResponse.json(await createCheckout(s.user.id, id));
});
