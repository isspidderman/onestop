import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "../db";
import { roles, sessions, userRoles, users } from "../db/schema";
import { randomToken, sha256 } from "../security/crypto";
import { env } from "../env";

export const SESSION_COOKIE = env.isProd ? "__Host-onestop_session" : "onestop_session";
const SESSION_DAYS = 7;
const ADMIN_SESSION_HOURS = 8;
const IDLE_MINUTES = 60 * 24; // touch at most once per minute; idle-expire after a day

export interface SessionUser {
  id: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  mfaEnabled: boolean;
  roles: { key: string; universityId: string | null }[];
}

export interface Session {
  id: string;
  mfaVerified: boolean;
  user: SessionUser;
}

export async function createSession(userId: string, meta: { ip?: string | null; userAgent?: string | null; admin?: boolean; mfaVerified?: boolean }) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + (meta.admin ? ADMIN_SESSION_HOURS * 3600e3 : SESSION_DAYS * 86400e3));
  await db.insert(sessions).values({
    id: sha256(token),
    userId,
    ip: meta.ip ?? null,
    userAgent: meta.userAgent?.slice(0, 300) ?? null,
    expiresAt,
    mfaVerified: !!meta.mfaVerified,
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return token;
}

export async function loadSessionByToken(token: string | undefined): Promise<Session | null> {
  if (!token || token.length > 100) return null;
  const sid = sha256(token);
  const rows = await db
    .select({ s: sessions, u: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sid), gt(sessions.expiresAt, new Date()), eq(users.status, "active")))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (Date.now() - row.s.lastSeenAt.getTime() > IDLE_MINUTES * 60e3) {
    await db.delete(sessions).where(eq(sessions.id, sid));
    return null;
  }
  if (Date.now() - row.s.lastSeenAt.getTime() > 60e3) {
    await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, sid));
  }
  const r = await db
    .select({ key: roles.key, universityId: userRoles.universityId })
    .from(userRoles)
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(eq(userRoles.userId, row.u.id));
  return {
    id: sid,
    mfaVerified: row.s.mfaVerified,
    user: {
      id: row.u.id,
      email: row.u.email,
      phone: row.u.phone,
      emailVerified: !!row.u.emailVerifiedAt,
      phoneVerified: !!row.u.phoneVerifiedAt,
      mfaEnabled: !!row.u.mfaEnabledAt,
      roles: r,
    },
  };
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  return loadSessionByToken(jar.get(SESSION_COOKIE)?.value);
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, sha256(token)));
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllSessions(userId: string, exceptSessionId?: string) {
  await db.delete(sessions).where(exceptSessionId ? and(eq(sessions.userId, userId), sql`${sessions.id} <> ${exceptSessionId}`) : eq(sessions.userId, userId));
}

export async function markSessionMfa(sessionId: string) {
  await db.update(sessions).set({ mfaVerified: true }).where(eq(sessions.id, sessionId));
}
