import { NextResponse } from "next/server";
import { sendVerificationEmail } from "@/lib/auth/service";
import { HttpError, requireUser, route } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";

export const POST = route(async () => {
  const s = await requireUser();
  if (s.user.emailVerified) return NextResponse.json({ ok: true });
  const lim = await rateLimit(`verify-resend:${s.user.id}`, 3, 3600);
  if (!lim.ok) throw new HttpError(429, "Please wait before requesting another email", lim.retryAfter);
  await sendVerificationEmail(s.user.id, s.user.email);
  return NextResponse.json({ ok: true });
});
