import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyOtp } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { HttpError, parseJson, requireUser, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";

export const POST = route(async (req) => {
  const s = await requireUser();
  const { code } = await parseJson(req, z.object({ code: z.string().max(10) }));
  const r = await verifyOtp(s.user.id, code);
  if (!r.ok) throw new HttpError(400, r.reason ?? "Invalid code");
  await db.update(users).set({ phone: r.target, phoneVerifiedAt: new Date() }).where(eq(users.id, s.user.id));
  await audit({ actorUserId: s.user.id, action: "auth.phone_verified", entityType: "user", entityId: s.user.id });
  return NextResponse.json({ ok: true });
});
