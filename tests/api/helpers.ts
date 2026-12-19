import { readFileSync } from "node:fs";
import { authenticator } from "otplib";
import pg from "pg";

export const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";
export const DEV_LOG = process.env.DEV_LOG ?? "/tmp/dev.log";
export const PASSWORD = "OneStop-demo-2027";
export const ADMIN_TOTP = process.env.SEED_ADMIN_TOTP_SECRET ?? "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://onestop:onestop@localhost:5432/onestop" });

/** Minimal HTTP client with a cookie jar, sending a same-site Origin by default. */
export class Client {
  cookies = new Map<string, string>();
  constructor(public origin: string | null = BASE) {}
  async req(method: string, path: string, body?: unknown, opts: { origin?: string | null; form?: FormData; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    const origin = opts.origin === undefined ? this.origin : opts.origin;
    if (origin) headers.origin = origin;
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    if (body !== undefined && !opts.form) headers["content-type"] = "application/json";
    const res = await fetch(BASE + path, { method, headers, body: opts.form ?? (body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined), redirect: "manual" });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const [k, ...v] = kv.split("=");
      if (/expires=Thu, 01 Jan 1970/i.test(c) || v.join("=") === "") this.cookies.delete(k);
      else this.cookies.set(k, v.join("="));
    }
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, json, text, headers: res.headers };
  }
  get(p: string) { return this.req("GET", p); }
  post(p: string, b: unknown = {}, o?: Parameters<Client["req"]>[3]) { return this.req("POST", p, b, o); }
  put(p: string, b: unknown) { return this.req("PUT", p, b); }
  del(p: string) { return this.req("DELETE", p); }
}

export function lastEmailLink(to: string, kind: "verify-email" | "reset-password"): string | null {
  const log = readFileSync(DEV_LOG, "utf8");
  const re = new RegExp(`\\[email\\] to=${to.replace(/[.+]/g, "\\$&")}[\\s\\S]*?(/${kind}\\?token=[A-Za-z0-9_-]+)`, "g");
  let m: RegExpExecArray | null;
  let last: string | null = null;
  while ((m = re.exec(log))) last = m[1];
  return last ? last.split("token=")[1] : null;
}

export function lastOtp(phone: string): string | null {
  const log = readFileSync(DEV_LOG, "utf8");
  const all = [...log.matchAll(new RegExp(`\\[sms\\] OTP for ${phone}: (\\d{6})`, "g"))];
  return all.length ? all[all.length - 1][1] : null;
}

let counter = 0;
export const uniqueEmail = (tag: string) => `t_${tag}_${Date.now()}_${counter++}@example.com`;

/** Register + verify a new student and return a signed-in client. */
export async function resetRateLimits() {
  await pool.query("delete from rate_limits where key like 'register:%' or key like 'login:ip:%'");
}

export async function newStudent(tag = "s", dob = "2005-01-15") {
  await resetRateLimits();
  const c = new Client();
  const email = uniqueEmail(tag);
  const r = await c.post("/api/auth/register", { email, password: PASSWORD + "x", fullName: "Test Student " + tag, dateOfBirth: dob, acceptTerms: true });
  if (r.status !== 200) throw new Error("register failed " + r.text);
  await new Promise((res) => setTimeout(res, 300));
  const token = lastEmailLink(email, "verify-email");
  const v = await c.post("/api/auth/verify-email", { token });
  if (v.status !== 200) throw new Error("verify failed " + v.text);
  return { c, email };
}

let adminClient: Client | null = null;

/** Admin sessions are cached per test file: TOTP codes are single-use, so a fresh login costs up to 30s. */
export async function loginAdmin() {
  if (adminClient) return adminClient;
  const c = new Client();
  const r = await c.post("/api/auth/login", { email: "admin@onestop.test", password: PASSWORD });
  if (r.status !== 200) throw new Error("admin login failed " + r.text);
  await pool.query("delete from rate_limits where key like 'mfa:%'");
  let m = await c.post("/api/auth/mfa/verify", { code: authenticator.generate(ADMIN_TOTP) });
  if (m.status === 400) {
    // Codes are single-use: wait for the next 30s step.
    await new Promise((r) => setTimeout(r, (authenticator.timeRemaining() + 1) * 1000));
    m = await c.post("/api/auth/mfa/verify", { code: authenticator.generate(ADMIN_TOTP) });
  }
  if (m.status !== 200) throw new Error("mfa failed " + m.text);
  adminClient = c;
  return c;
}

export async function programmeId(slug: string, name: string) {
  const r = await pool.query(`select p.id from programmes p join universities u on u.id = p.university_id where u.slug = $1 and p.name = $2`, [slug, name]);
  return r.rows[0].id as string;
}

export const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6300010000000500010d0a2db40000000049454e44ae426082", "hex");
export const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

export function fileForm(buf: Buffer, name: string, category: string, type = "application/octet-stream", extra: Record<string, string> = {}) {
  const f = new FormData();
  f.set("file", new Blob([new Uint8Array(buf)], { type }), name);
  f.set("category", category);
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}
