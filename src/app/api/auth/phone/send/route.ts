import { and, eq, ne, isNotNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { issueToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { HttpError, parseJson, requireUser, route } from "@/lib/http";
import { sendOtpSms } from "@/lib/notifications/sms";
import { rateLimit } from "@/lib/security/rate-limit";

export const POST = route(async (req) => {
  const s = await requireUser();
  const { phone } = await parseJson(req, z.object({ phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number") }));
  const lim = await rateLimit(`otp:${s.user.id}`, 5, 3600);
  const plim = await rateLimit(`otp:phone:${phone}`, 5, 3600);
  if (!lim.ok || !plim.ok) throw new HttpError(429, "Too many codes requested. Try again later.", Math.max(lim.retryAfter, plim.retryAfter));
  const taken = await db.select({ id: users.id }).from(users).where(and(eq(users.phone, phone), isNotNull(users.phoneVerifiedAt), ne(users.id, s.user.id)));
  if (taken.length) throw new HttpError(409, "This number is already verified on another account");
  const code = await issueToken(s.user.id, "phone_otp", phone);
  await sendOtpSms(phone, code);
  return NextResponse.json({ ok: true });
});
