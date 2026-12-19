import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { HttpError, parseJson, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";

export const POST = route(async (req) => {
  const { token } = await parseJson(req, z.object({ token: z.string().max(100) }));
  const userId = await consumeToken(token, "email_verify");
  if (!userId) throw new HttpError(400, "This link is invalid or has expired");
  await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  await audit({ actorUserId: userId, action: "auth.email_verified", entityType: "user", entityId: userId });
  return NextResponse.json({ ok: true });
});
