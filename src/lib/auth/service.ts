import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { consentRecords, roles, studentProfiles, userRoles, users } from "../db/schema";
import { HttpError } from "../http";
import { audit } from "../security/audit";
import { rateLimit } from "../security/rate-limit";
import { sendEmail } from "../notifications/email";
import { env } from "../env";
import { hashPassword, passwordProblems, verifyPassword } from "./password";
import { issueToken } from "./tokens";
import { isAdminRole } from "./rbac";

export const TERMS_VERSION = "2026-12";
const MAX_FAILED = 8;
const LOCK_MINUTES = 15;

export function ageOn(dob: string, now = new Date()) {
  const d = new Date(dob + "T00:00:00Z");
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

export async function registerStudent(input: {
  email: string;
  password: string;
  fullName: string;
  dateOfBirth: string;
  acceptTerms: boolean;
  guardianConsent?: boolean;
  ip: string | null;
}) {
  const email = input.email.trim().toLowerCase();
  const problem = passwordProblems(input.password, email);
  if (problem) throw new HttpError(422, problem);
  if (!input.acceptTerms) throw new HttpError(422, "Please accept the terms and privacy policy");
  const age = ageOn(input.dateOfBirth);
  if (age < 13 || age > 80) throw new HttpError(422, "Enter a valid date of birth");
  // DPDP Act 2023: processing a child's (under 18) personal data needs verifiable parental consent.
  if (age < 18 && !input.guardianConsent) throw new HttpError(422, "A parent or guardian must consent for applicants under 18");

  const passwordHash = await hashPassword(input.password);
  const created = await db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({ email, passwordHash }).onConflictDoNothing().returning();
    if (!u) return null;
    const [role] = await tx.select().from(roles).where(eq(roles.key, "student"));
    await tx.insert(userRoles).values({ userId: u.id, roleId: role.id });
    await tx.insert(studentProfiles).values({ userId: u.id, fullName: input.fullName.trim(), dateOfBirth: input.dateOfBirth, nationality: "Indian" });
    const consents = [
      { kind: "terms", granted: true },
      { kind: "privacy", granted: true },
      ...(age < 18 ? [{ kind: "guardian_consent", granted: true }] : []),
    ];
    for (const c of consents) await tx.insert(consentRecords).values({ userId: u.id, version: TERMS_VERSION, ip: input.ip, ...c });
    await audit({ actorUserId: u.id, action: "auth.register", entityType: "user", entityId: u.id, ip: input.ip }, tx);
    return u;
  });
  if (!created) {
    // Do not reveal whether the email exists: tell the owner by email instead.
    await sendEmail({ to: email, subject: "OneStop sign-up attempt", text: "Someone tried to create a OneStop account with this email. If this was you, sign in or reset your password instead." });
    return null;
  }
  await sendVerificationEmail(created.id, email);
  return created;
}

export async function sendVerificationEmail(userId: string, email: string) {
  const token = await issueToken(userId, "email_verify");
  await sendEmail({ to: email, subject: "Verify your OneStop email", text: `Confirm your email address:\n${env.appUrl}/verify-email?token=${token}\n\nThis link expires in 24 hours.` });
}

export async function authenticate(emailRaw: string, password: string, ip: string | null) {
  const email = emailRaw.trim().toLowerCase();
  const ipLimit = await rateLimit(`login:ip:${ip ?? "unknown"}`, 30, 15 * 60);
  const emailLimit = await rateLimit(`login:email:${email}`, 10, 15 * 60);
  if (!ipLimit.ok || !emailLimit.ok) throw new HttpError(429, "Too many sign-in attempts. Try again later.", Math.max(ipLimit.retryAfter, emailLimit.retryAfter));

  const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`);
  const ok = await verifyPassword(u?.passwordHash ?? null, password);
  if (!u || u.status !== "active") {
    throw new HttpError(401, "Incorrect email or password");
  }
  if (u.lockedUntil && u.lockedUntil > new Date()) throw new HttpError(423, "Account temporarily locked after repeated failed attempts. Try again later or reset your password.");
  if (!ok) {
    const failed = u.failedLogins + 1;
    await db.update(users).set({ failedLogins: failed, lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60e3) : null }).where(eq(users.id, u.id));
    await audit({ actorUserId: u.id, action: "auth.login_failed", entityType: "user", entityId: u.id, ip });
    throw new HttpError(401, "Incorrect email or password");
  }
  await db.update(users).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, u.id));
  const r = await db.select({ key: roles.key }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).where(eq(userRoles.userId, u.id));
  const admin = r.some((x) => isAdminRole(x.key));
  await audit({ actorUserId: u.id, action: "auth.login", entityType: "user", entityId: u.id, ip });
  return { user: u, admin };
}

export async function requestPasswordReset(emailRaw: string, ip: string | null) {
  const email = emailRaw.trim().toLowerCase();
  const lim = await rateLimit(`reset:${email}`, 3, 3600);
  const ipLim = await rateLimit(`reset:ip:${ip ?? "unknown"}`, 20, 3600);
  if (!lim.ok || !ipLim.ok) return; // silently drop; response is identical either way
  const [u] = await db.select().from(users).where(and(sql`lower(${users.email}) = ${email}`, eq(users.status, "active")));
  if (!u) return;
  const token = await issueToken(u.id, "password_reset");
  await sendEmail({ to: u.email, subject: "Reset your OneStop password", text: `Reset your password:\n${env.appUrl}/reset-password?token=${token}\n\nThis link expires in 30 minutes. If you didn't ask for this, ignore this email.` });
  await audit({ actorUserId: u.id, action: "auth.reset_requested", entityType: "user", entityId: u.id, ip });
}
