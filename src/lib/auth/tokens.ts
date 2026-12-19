import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { verificationTokens } from "../db/schema";
import { numericCode, randomToken, sha256 } from "../security/crypto";

type Purpose = "email_verify" | "password_reset" | "phone_otp";

const TTL: Record<Purpose, number> = { email_verify: 24 * 3600, password_reset: 30 * 60, phone_otp: 10 * 60 };
const MAX_OTP_ATTEMPTS = 5;

/** Issue a single-use token. Older unconsumed tokens of the same purpose are invalidated. */
export async function issueToken(userId: string, purpose: Purpose, target?: string): Promise<string> {
  const raw = purpose === "phone_otp" ? numericCode(6) : randomToken(32);
  await db
    .update(verificationTokens)
    .set({ consumedAt: new Date() })
    .where(and(eq(verificationTokens.userId, userId), eq(verificationTokens.purpose, purpose), isNull(verificationTokens.consumedAt)));
  // OTPs are short, so their hash is bound to the user to avoid cross-user collisions.
  await db.insert(verificationTokens).values({
    userId,
    purpose,
    target: target ?? null,
    tokenHash: purpose === "phone_otp" ? sha256(`${userId}:${raw}:${Date.now()}:${randomToken(8)}`) : sha256(raw),
    otpHash: purpose === "phone_otp" ? sha256(`${userId}:${raw}`) : null,
    expiresAt: new Date(Date.now() + TTL[purpose] * 1000),
  });
  return raw;
}

/** Consume a link token (email verify / reset). Returns the user id or null. */
export async function consumeToken(raw: string, purpose: "email_verify" | "password_reset"): Promise<string | null> {
  if (!raw || raw.length > 100) return null;
  const rows = await db
    .update(verificationTokens)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(verificationTokens.tokenHash, sha256(raw)),
        eq(verificationTokens.purpose, purpose),
        isNull(verificationTokens.consumedAt),
        gt(verificationTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: verificationTokens.userId });
  return rows[0]?.userId ?? null;
}

/** Verify a phone OTP with an attempt limit. */
export async function verifyOtp(userId: string, code: string): Promise<{ ok: boolean; target?: string | null; reason?: string }> {
  const [tok] = await db
    .select()
    .from(verificationTokens)
    .where(and(eq(verificationTokens.userId, userId), eq(verificationTokens.purpose, "phone_otp"), isNull(verificationTokens.consumedAt), gt(verificationTokens.expiresAt, new Date())))
    .orderBy(sql`${verificationTokens.createdAt} desc`)
    .limit(1);
  if (!tok) return { ok: false, reason: "Code expired. Request a new one." };
  if (tok.attempts >= MAX_OTP_ATTEMPTS) return { ok: false, reason: "Too many attempts. Request a new code." };
  await db.update(verificationTokens).set({ attempts: tok.attempts + 1 }).where(eq(verificationTokens.id, tok.id));
  if (!/^\d{6}$/.test(code) || sha256(`${userId}:${code}`) !== tok.otpHash) return { ok: false, reason: "Incorrect code" };
  const done = await db
    .update(verificationTokens)
    .set({ consumedAt: new Date() })
    .where(and(eq(verificationTokens.id, tok.id), isNull(verificationTokens.consumedAt)))
    .returning({ id: verificationTokens.id });
  return done.length ? { ok: true, target: tok.target } : { ok: false, reason: "Code already used" };
}
