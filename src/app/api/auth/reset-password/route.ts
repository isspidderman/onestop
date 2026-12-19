import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, passwordProblems } from "@/lib/auth/password";
import { destroyAllSessions } from "@/lib/auth/session";
import { consumeToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { clientIp, HttpError, parseJson, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";

export const POST = route(async (req) => {
  const { token, password } = await parseJson(req, z.object({ token: z.string().max(100), password: z.string().max(128) }));
  const userId = await consumeToken(token, "password_reset");
  if (!userId) throw new HttpError(400, "This link is invalid or has expired");
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  const problem = passwordProblems(password, u.email);
  if (problem) throw new HttpError(422, problem);
  await db.update(users).set({ passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null, emailVerifiedAt: u.emailVerifiedAt ?? new Date() }).where(eq(users.id, userId));
  await destroyAllSessions(userId); // sign out everywhere
  await audit({ actorUserId: userId, action: "auth.password_reset", entityType: "user", entityId: userId, ip: await clientIp() });
  return NextResponse.json({ ok: true });
});
