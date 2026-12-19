import { and, eq, isNull, lt, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyTotp } from "@/lib/auth/mfa";
import { isAdminRole } from "@/lib/auth/rbac";
import { markSessionMfa } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { clientIp, forbidden, HttpError, parseJson, requireUser, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";
import { decrypt } from "@/lib/security/crypto";
import { rateLimit } from "@/lib/security/rate-limit";

export const POST = route(async (req) => {
  const s = await requireUser();
  if (!s.user.roles.some((r) => isAdminRole(r.key))) throw forbidden();
  const lim = await rateLimit(`mfa:${s.user.id}`, 5, 300);
  if (!lim.ok) throw new HttpError(429, "Too many attempts. Wait a few minutes.", lim.retryAfter);
  const { code } = await parseJson(req, z.object({ code: z.string().max(10) }));
  const [u] = await db.select().from(users).where(eq(users.id, s.user.id));
  if (!u.mfaSecretEnc) throw new HttpError(409, "Set up MFA first");
  const step = verifyTotp(decrypt(u.mfaSecretEnc), code);
  if (step === null || (u.mfaLastStep !== null && step <= u.mfaLastStep)) {
    await audit({ actorUserId: u.id, action: "auth.mfa_failed", entityType: "user", entityId: u.id, ip: await clientIp() });
    throw new HttpError(400, "Incorrect code");
  }
  // Atomically claim this time-step so the same code cannot be used twice.
  const claimed = await db
    .update(users)
    .set({ mfaLastStep: step, mfaEnabledAt: u.mfaEnabledAt ?? new Date() })
    .where(and(eq(users.id, u.id), or(isNull(users.mfaLastStep), lt(users.mfaLastStep, step))))
    .returning({ id: users.id });
  if (!claimed.length) throw new HttpError(400, "Incorrect code");
  await markSessionMfa(s.id);
  await audit({ actorUserId: u.id, action: u.mfaEnabledAt ? "auth.mfa_verified" : "auth.mfa_enabled", entityType: "user", entityId: u.id, ip: await clientIp() });
  return NextResponse.json({ ok: true });
});
