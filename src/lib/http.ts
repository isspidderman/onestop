import "server-only";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getSession, type Session } from "./auth/session";
import { isAdminRole, permissionsFor, type Permission } from "./auth/rbac";
import { env } from "./env";

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export const unauthorized = () => new HttpError(401, "Please sign in");
export const forbidden = () => new HttpError(403, "You do not have permission to do this");
export const notFound = (what = "Not found") => new HttpError(404, what);

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wrap a route handler: CSRF origin check on mutations, uniform error responses. */
export function route<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) await assertSameOrigin(req);
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) {
        return NextResponse.json({ error: e.message, details: e.details }, { status: e.status, headers: e.status === 429 ? { "Retry-After": String(e.details ?? 60) } : undefined });
      }
      if (e instanceof ZodError) {
        return NextResponse.json({ error: "Invalid input", details: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
      }
      console.error("[api] unhandled", e);
      return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}

/**
 * CSRF defence: session cookies are SameSite=Lax, and every state-changing
 * request must carry an Origin (or Referer) header matching APP_URL.
 */
export async function assertSameOrigin(req: Request) {
  if (new URL(req.url).pathname.startsWith("/api/webhooks/")) return; // authenticated by signature instead
  const origin = req.headers.get("origin") ?? (req.headers.get("referer") ? new URL(req.headers.get("referer")!).origin : null);
  const allowed = new URL(env.appUrl).origin;
  const self = new URL(req.url).origin;
  if (!origin || (origin !== allowed && origin !== self)) throw new HttpError(403, "Cross-site request blocked");
}

export async function parseJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 1_000_000) throw new HttpError(413, "Request too large");
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
  return schema.parse(body);
}

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  // Trust only the first hop added by our own proxy/CDN (configure TRUST_PROXY accordingly).
  if (process.env.TRUST_PROXY === "true") return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  return h.get("x-real-ip") ?? null;
}

export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (!s) throw unauthorized();
  return s;
}

export async function requireStudent(opts: { verified?: boolean } = { verified: true }): Promise<Session> {
  const s = await requireUser();
  if (!s.user.roles.some((r) => r.key === "student")) throw forbidden();
  if (opts.verified !== false && !s.user.emailVerified) throw new HttpError(403, "Verify your email address first");
  return s;
}

/** Admin APIs: role + permission + MFA-verified session. */
export async function requireAdmin(permission?: Permission): Promise<Session & { permissions: Set<Permission> }> {
  const s = await requireUser();
  const keys = s.user.roles.map((r) => r.key);
  if (!keys.some(isAdminRole)) throw forbidden();
  if (!s.user.mfaEnabled || !s.mfaVerified) throw new HttpError(403, "Multi-factor authentication required");
  const perms = permissionsFor(keys);
  if (permission && !perms.has(permission)) throw forbidden();
  return { ...s, permissions: perms };
}
