import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { newTotpSecret, totpQr } from "@/lib/auth/mfa";
import { isAdminRole } from "@/lib/auth/rbac";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { forbidden, HttpError, requireUser, route } from "@/lib/http";
import { encrypt } from "@/lib/security/crypto";

/** Start TOTP enrolment. Only for admins who have not yet enabled MFA. */
export const POST = route(async () => {
  const s = await requireUser();
  if (!s.user.roles.some((r) => isAdminRole(r.key))) throw forbidden();
  if (s.user.mfaEnabled) throw new HttpError(409, "MFA is already enabled. Ask a super admin to reset it.");
  const secret = newTotpSecret();
  await db.update(users).set({ mfaSecretEnc: encrypt(secret) }).where(eq(users.id, s.user.id));
  const qr = await totpQr(s.user.email, secret);
  return NextResponse.json({ qr: qr.dataUrl, secret });
});
