import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticate } from "@/lib/auth/service";
import { createSession } from "@/lib/auth/session";
import { clientIp, parseJson, route } from "@/lib/http";

const schema = z.object({ email: z.string().max(254), password: z.string().max(128) });

export const POST = route(async (req) => {
  const ip = await clientIp();
  const { email, password } = await parseJson(req, schema);
  const { user, admin } = await authenticate(email, password, ip);
  await createSession(user.id, { ip, userAgent: req.headers.get("user-agent"), admin });
  if (admin) return NextResponse.json({ ok: true, next: user.mfaEnabledAt ? "/admin/mfa" : "/admin/mfa?setup=1" });
  return NextResponse.json({ ok: true, next: user.emailVerifiedAt ? "/dashboard" : "/verify-email" });
});
