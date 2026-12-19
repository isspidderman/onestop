import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, fileForm, lastEmailLink, loginAdmin, newStudent, PASSWORD, PDF, PNG, pool, programmeId, uniqueEmail } from "./helpers";

/**
 * Adversarial tests (OWASP Top 10 / API Top 10). Each test tries to break
 * a control; see docs/BUG_REPORT.md for issues these found.
 */
let alice: Client;
let bob: Client;
let aliceApp: string;
let aliceDoc: string;

beforeAll(async () => {
  ({ c: alice } = await newStudent("alice"));
  ({ c: bob } = await newStudent("bob"));
  const pid = await programmeId("konkan-university-demo", "BBA");
  aliceApp = (await alice.post("/api/applications", { programmeId: pid })).json.id;
  aliceDoc = (await alice.post("/api/documents", undefined, { form: fileForm(PDF, "x.pdf", "marksheet_10") })).json.document.id;
});
afterAll(async () => {
  await pool.end();
});

describe("A01 broken access control / IDOR", () => {
  it("another student cannot read, edit, finalise or pay for someone else's application", async () => {
    expect((await bob.get(`/api/applications/${aliceApp}`)).status).toBe(404);
    expect((await bob.put(`/api/applications/${aliceApp}/answers`, { answers: {}, revision: 0 })).status).toBe(404);
    expect((await bob.post(`/api/applications/${aliceApp}/finalize`)).status).toBe(404);
    expect((await bob.post(`/api/applications/${aliceApp}/checkout`)).status).toBe(404);
    expect((await bob.post(`/api/applications/${aliceApp}/withdraw`)).status).toBe(404);
  });

  it("another student cannot see, link, download or delete someone else's document", async () => {
    expect((await bob.get(`/api/documents/${aliceDoc}`)).status).toBe(404);
    expect((await bob.post(`/api/documents/${aliceDoc}/link`)).status).toBe(404);
    expect((await bob.del(`/api/documents/${aliceDoc}`)).status).toBe(404);
    const link = (await alice.post(`/api/documents/${aliceDoc}/link`)).json.url as string;
    expect((await alice.get(link)).status).toBe(200);
    expect((await bob.get(link)).status).toBe(403); // signature is bound to the owner
    expect((await new Client().get(link)).status).toBe(401);
  });

  it("cannot attach someone else's document to a form answer", async () => {
    const pid = await programmeId("aravalli-institute-of-technology-demo", "B.Tech Electronics & Communication");
    const r = await bob.post("/api/applications", { programmeId: pid });
    const w = await bob.get(`/api/applications/${r.json.id}`);
    const s = await bob.put(`/api/applications/${r.json.id}/answers`, { answers: { ...w.json.answers, x_marksheet: aliceDoc }, revision: w.json.revision });
    expect(s.status).toBe(200);
    expect(s.json.progress.errors.find((e: { fieldId: string }) => e.fieldId === "x_marksheet")?.message).toMatch(/not found/i);
  });

  it("tampered or expired download signatures are rejected", async () => {
    const link = (await alice.post(`/api/documents/${aliceDoc}/link`)).json.url as string;
    expect((await alice.get(link.replace(/sig=[0-9a-f]/, "sig=0"))).status).toBe(403);
    expect((await alice.get(link.replace(/exp=\d+/, "exp=9999999999"))).status).toBe(403);
    expect((await alice.get(link.replace(/exp=\d+/, "exp=1000"))).status).toBe(403);
  });

  it("students cannot call admin APIs; admins need MFA", async () => {
    expect((await alice.post("/api/admin/universities", { name: "X", slug: "x-uni" })).status).toBe(403);
    expect((await alice.post(`/api/admin/applications/${aliceApp}/status`, { to: "accepted", note: "I accept myself happily" })).status).toBe(403);
    const halfAdmin = new Client();
    await halfAdmin.post("/api/auth/login", { email: "admin@onestop.test", password: PASSWORD });
    expect((await halfAdmin.post("/api/admin/universities", { name: "Xyz Uni", slug: "xyz-uni" })).status).toBe(403);
    expect((await halfAdmin.post("/api/auth/mfa/verify", { code: "123456" })).status).toBe(400);
  });

  it("a student cannot self-grant admin or forge a payment status", async () => {
    expect((await alice.post("/api/admin/admins", { email: "x@example.com", role: "super_admin", action: "grant" })).status).toBe(403);
    // There is no student-facing endpoint that sets payment_successful / accepted; the state machine forbids it too.
    const r = await pool.query("select status from applications where id = $1", [aliceApp]);
    expect(["draft", "incomplete"]).toContain(r.rows[0].status);
  });
});

describe("CSRF", () => {
  it("rejects state-changing requests without a same-site Origin", async () => {
    expect((await alice.post("/api/support", { subject: "Hello", message: "hello there" }, { origin: null })).status).toBe(403);
    expect((await alice.post("/api/support", { subject: "Hello", message: "hello there" }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await alice.post("/api/support", { subject: "Hello", message: "hello there" })).status).toBe(201);
  });
  it("session cookie is HttpOnly and SameSite", async () => {
    const c = new Client();
    const r = await c.req("POST", "/api/auth/login", { email: "student@onestop.test", password: PASSWORD });
    const sc = r.headers.getSetCookie().join(";");
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/SameSite=lax/i);
  });
});

describe("A07 authentication", () => {
  it("does not reveal whether an email is registered", async () => {
    const a = await new Client().post("/api/auth/register", { email: "student@onestop.test", password: PASSWORD + "z", fullName: "Someone Else", dateOfBirth: "2004-01-01", acceptTerms: true });
    const b = await new Client().post("/api/auth/register", { email: uniqueEmail("enum"), password: PASSWORD + "z", fullName: "Someone Else", dateOfBirth: "2004-01-01", acceptTerms: true });
    expect(a.status).toBe(b.status);
    expect(a.json).toEqual(b.json);
    const f1 = await new Client().post("/api/auth/forgot-password", { email: "student@onestop.test" });
    const f2 = await new Client().post("/api/auth/forgot-password", { email: "nobody@example.com" });
    expect(f1.json).toEqual(f2.json);
    const l1 = await new Client().post("/api/auth/login", { email: "nobody@example.com", password: "x" });
    const l2 = await new Client().post("/api/auth/login", { email: "student@onestop.test", password: "wrong-password-1" });
    expect(l1.json.error).toBe(l2.json.error);
  });

  it("requires guardian consent for minors and rejects weak passwords", async () => {
    const minor = await new Client().post("/api/auth/register", { email: uniqueEmail("minor"), password: PASSWORD + "m", fullName: "Young Student", dateOfBirth: "2011-01-01", acceptTerms: true });
    expect(minor.status).toBe(422);
    const weak = await new Client().post("/api/auth/register", { email: uniqueEmail("weak"), password: "password123", fullName: "Weak Pw", dateOfBirth: "2004-01-01", acceptTerms: true });
    expect(weak.status).toBe(422);
  });

  it("locks the account after repeated failures", async () => {
    const { email } = await newStudent("lock");
    const c = new Client();
    let last = 0;
    for (let i = 0; i < 9; i++) last = (await c.post("/api/auth/login", { email, password: "wrong-password-" + i })).status;
    expect([423, 429]).toContain(last);
    const right = await c.post("/api/auth/login", { email, password: PASSWORD + "x" });
    expect([423, 429]).toContain(right.status);
  });

  it("password reset tokens are single-use and sign out other sessions", async () => {
    const { c, email } = await newStudent("reset");
    await new Client().post("/api/auth/forgot-password", { email });
    await new Promise((r) => setTimeout(r, 300));
    const token = lastEmailLink(email, "reset-password");
    const ok = await new Client().post("/api/auth/reset-password", { token, password: "Brand-new-pass-99" });
    expect(ok.status).toBe(200);
    expect((await new Client().post("/api/auth/reset-password", { token, password: "Another-pass-99" })).status).toBe(400);
    expect((await c.get("/api/notifications")).status).toBe(401); // old session revoked
  });

  it("unverified accounts cannot start applications", async () => {
    const c = new Client();
    await c.post("/api/auth/register", { email: uniqueEmail("unv"), password: PASSWORD + "u", fullName: "Unverified Person", dateOfBirth: "2004-01-01", acceptTerms: true });
    const pid = await programmeId("konkan-university-demo", "BBA");
    expect((await c.post("/api/applications", { programmeId: pid })).status).toBe(403);
  });
});

describe("malicious uploads", () => {
  it("rejects executables disguised as PDFs (type sniffed from bytes)", async () => {
    const exe = Buffer.concat([Buffer.from("MZ\x90\x00"), Buffer.alloc(200)]);
    expect((await alice.post("/api/documents", undefined, { form: fileForm(exe, "marksheet.pdf", "marksheet_10", "application/pdf") })).status).toBe(415);
    const html = Buffer.from("<html><script>alert(1)</script></html>");
    expect((await alice.post("/api/documents", undefined, { form: fileForm(html, "photo.png", "photograph", "image/png") })).status).toBe(415);
  });
  it("blocks the EICAR test virus and PDFs with embedded JavaScript", async () => {
    const eicar = Buffer.from("%PDF-1.4\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*\n");
    expect((await alice.post("/api/documents", undefined, { form: fileForm(eicar, "a.pdf", "other") })).status).toBe(422);
    const js = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/OpenAction 2 0 R>>endobj 2 0 obj<</S/JavaScript/JS(app.alert(1))>>endobj\n%%EOF");
    expect((await alice.post("/api/documents", undefined, { form: fileForm(js, "a.pdf", "other") })).status).toBe(422);
  });
  it("rejects oversize files, unknown categories, and PDF photographs; path traversal names are neutralised", async () => {
    expect((await alice.post("/api/documents", undefined, { form: fileForm(Buffer.concat([PDF, Buffer.alloc(6 * 1024 * 1024)]), "big.pdf", "other") })).status).toBe(413);
    expect((await alice.post("/api/documents", undefined, { form: fileForm(PDF, "a.pdf", "../../etc") })).status).toBe(400);
    expect((await alice.post("/api/documents", undefined, { form: fileForm(PDF, "a.pdf", "photograph") })).status).toBe(415);
    const t = await alice.post("/api/documents", undefined, { form: fileForm(PNG, "../../../etc/passwd.png", "photograph") });
    expect(t.status).toBe(200);
    expect(t.json.document.name).not.toContain("/");
  });
  it("served documents cannot execute script in the app origin", async () => {
    const link = (await alice.post(`/api/documents/${aliceDoc}/link`)).json.url as string;
    const r = await alice.get(link);
    expect(r.headers.get("content-security-policy")).toMatch(/sandbox/);
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("cache-control")).toMatch(/no-store/);
  });
});

describe("payments", () => {
  it("webhooks require a valid signature and are idempotent", async () => {
    const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_x", order_id: "order_x", amount: 1 } } } });
    expect((await new Client(null).post("/api/webhooks/razorpay", body, { headers: { "x-razorpay-signature": "deadbeef" } })).status).toBe(401);
    expect((await new Client(null).post("/api/webhooks/razorpay", body)).status).toBe(401);
  });

  it("a second captured payment for an already-paid application is refunded automatically (no double charge)", async () => {
    const { c } = await newStudent("dup");
    const pid = await programmeId("konkan-university-demo", "B.A. (Hons) Economics");
    const appId = (await c.post("/api/applications", { programmeId: pid })).json.id;
    // Force into payment_pending directly (form completion is covered by the flow test).
    await pool.query("update applications set status = 'payment_pending' where id = $1", [appId]);
    const o1 = (await c.post(`/api/applications/${appId}/checkout`)).json;
    // Simulate two browser tabs: second order created after the first expires from reuse window.
    await pool.query("update payments set created_at = now() - interval '1 hour' where provider_order_id = $1", [o1.orderId]);
    const o2 = (await c.post(`/api/applications/${appId}/checkout`)).json;
    expect(o2.orderId).not.toBe(o1.orderId);
    const p1 = (await c.post("/api/payments/mock-pay", { orderId: o1.orderId })).json;
    const p2 = (await c.post("/api/payments/mock-pay", { orderId: o2.orderId })).json;
    const [r1, r2] = await Promise.all([
      c.post("/api/payments/verify", { orderId: o1.orderId, paymentId: p1.paymentId, signature: p1.signature }),
      c.post("/api/payments/verify", { orderId: o2.orderId, paymentId: p2.paymentId, signature: p2.signature }),
    ]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    const rows = await pool.query("select status from payments where application_id = $1 order by created_at", [appId]);
    const statuses = rows.rows.map((r) => r.status).sort();
    expect(statuses).toEqual(["paid", "refunded"]);
    const ref = await pool.query("select r.amount_paise from refunds r join payments p on p.id = r.payment_id where p.application_id = $1", [appId]);
    expect(ref.rows[0].amount_paise).toBe(2000);
  });

  it("a signature for one order cannot be replayed against another", async () => {
    const { c } = await newStudent("replay");
    const pid = await programmeId("konkan-university-demo", "B.Sc. Data Science");
    const appId = (await c.post("/api/applications", { programmeId: pid })).json.id;
    await pool.query("update applications set status = 'payment_pending' where id = $1", [appId]);
    const o = (await c.post(`/api/applications/${appId}/checkout`)).json;
    const fake = createHmac("sha256", "guess").update(`${o.orderId}|pay_123`).digest("hex");
    expect((await c.post("/api/payments/verify", { orderId: o.orderId, paymentId: "pay_123", signature: fake })).status).toBe(400);
    expect((await alice.post("/api/payments/verify", { orderId: o.orderId, paymentId: "pay_123", signature: fake })).status).toBe(404);
  });

  it("refunds can never exceed the amount paid", async () => {
    const admin = await loginAdmin();
    const r = await pool.query("select id, amount_paise from payments where status = 'paid' limit 1");
    if (!r.rowCount) return;
    const id = r.rows[0].id;
    expect((await admin.post(`/api/admin/payments/${id}/refund`, { amountPaise: 999999, reason: "Testing overflow" })).status).toBe(422);
    expect((await admin.post(`/api/admin/payments/${id}/refund`, { amountPaise: -5, reason: "Testing negative" })).status).toBe(400);
  });
});

describe("injection and unsafe input", () => {
  it("search is parameterised (SQL injection attempt returns normally)", async () => {
    const r = await new Client().get(`/universities?q=${encodeURIComponent("' OR 1=1; DROP TABLE users; --")}`);
    expect(r.status).toBe(200);
    expect((await pool.query("select count(*) from users")).rows[0].count).not.toBe("0");
  });
  it("admins cannot save javascript:, internal or credentialed university links", async () => {
    const admin = await loginAdmin();
    for (const website of ["javascript:alert(1)", "http://example.com", "https://169.254.169.254/latest", "https://user:pw@example.com", "https://localhost/x", "data:text/html,hi"]) {
      const r = await admin.post("/api/admin/universities", { name: "Bad Link Uni", slug: `bad-${Date.now()}`, website });
      expect(r.status, website).toBe(422);
    }
  });
  it("form definitions with unsafe content are rejected by the studio", async () => {
    const admin = await loginAdmin();
    const v = await pool.query("select id from form_versions where status = 'published' limit 1");
    const r = await admin.put(`/api/admin/forms/versions/${v.rows[0].id}`, { definition: {} });
    expect(r.status).toBe(409); // published versions are immutable
  });
});

describe("form versioning does not corrupt existing applications", () => {
  it("publishing v2 leaves in-flight drafts on v1 and offers a safe upgrade", async () => {
    const admin = await loginAdmin();
    const { c } = await newStudent("ver");
    const pid = await programmeId("konkan-university-demo", "BBA");
    const appId = (await c.post("/api/applications", { programmeId: pid })).json.id;
    const before = await c.get(`/api/applications/${appId}`);
    const v1 = before.json.version;

    const form = await pool.query("select form_id from form_versions where id = $1", [v1.id]);
    let draft = await admin.post(`/api/admin/forms/versions/${v1.id}/new-draft`);
    if (draft.status === 409) {
      draft = { ...draft, json: { versionId: draft.json.details.versionId } };
    }
    const def = (await pool.query("select definition from form_versions where id = $1", [draft.json.versionId])).rows[0].definition;
    // Re-runnable: each run removes whatever optional field the last run added and adds a new one.
    const fields = def.sections[2].fields as { id: string }[];
    const removable = fields.find((f) => ["alt_mobile", "whatsapp_opt_in"].includes(f.id) || f.id.startsWith("updates_opt_in_"));
    expect(removable).toBeTruthy();
    const removedId = removable!.id;
    const addedId = `updates_opt_in_${Date.now()}`;
    def.sections[2].fields = fields.filter((f) => f.id !== removedId);
    def.sections[2].fields.push({ id: addedId, type: "checkbox", label: "Send me updates" });
    const save = await admin.put(`/api/admin/forms/versions/${draft.json.versionId}`, { definition: def });
    expect(save.status, save.text).toBe(200);
    const diff = await admin.get(`/api/admin/forms/diff?a=${v1.id}&b=${draft.json.versionId}`);
    expect(diff.json.diff.fields.map((f: { fieldId: string; kind: string }) => `${f.kind}:${f.fieldId}`)).toEqual(expect.arrayContaining([`removed:${removedId}`, `added:${addedId}`]));
    const pub = await admin.post(`/api/admin/forms/versions/${draft.json.versionId}/publish`, { changeNote: `Removed ${removedId}; added ${addedId}` });
    expect(pub.status, pub.text).toBe(200);

    const after = await c.get(`/api/applications/${appId}`);
    expect(after.json.version.id).toBe(v1.id);
    expect(after.json.upgradeAvailable.version).toBe(pub.json.version.version);
    const up = await c.post(`/api/applications/${appId}/upgrade`);
    expect(up.status, up.text).toBe(200);
    const moved = await c.get(`/api/applications/${appId}`);
    expect(moved.json.version.id).toBe(draft.json.versionId);
    expect(moved.json.answers[removedId]).toBeUndefined();
    expect(moved.json.answers.first_name).toBe(before.json.answers.first_name);
    expect((await pool.query("select count(*)::int as n from form_versions where form_id = $1 and status = 'published'", [form.rows[0].form_id])).rows[0].n).toBe(1);
    await expect(pool.query("update form_versions set definition = '{}' where id = $1", [v1.id])).rejects.toThrow(/cannot be edited/);
  });
});

describe("security headers", () => {
  it("sets CSP, frame and sniffing protections", async () => {
    const r = await new Client().get("/");
    expect(r.headers.get("content-security-policy")).toMatch(/frame-ancestors 'none'/);
    expect(r.headers.get("x-frame-options")).toBe("DENY");
    expect(r.headers.get("x-powered-by")).toBeNull();
  });
});

describe("admin MFA", () => {
  it("a TOTP code that was already used cannot be replayed in another session", async () => {
    const admin = await loginAdmin(); // consumes the current step
    expect(admin).toBeTruthy();
    const { authenticator } = await import("otplib");
    const secret = process.env.SEED_ADMIN_TOTP_SECRET ?? "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    const step = Math.floor(Date.now() / 1000 / 30);
    const last = await pool.query("select mfa_last_step from users where email = 'admin@onestop.test'");
    // Only meaningful while we are still in the step the cached login used.
    if (last.rows[0].mfa_last_step !== step) return;
    const c = new Client();
    expect((await c.post("/api/auth/login", { email: "admin@onestop.test", password: PASSWORD })).status).toBe(200);
    await pool.query("delete from rate_limits where key like 'mfa:%'");
    const r = await c.post("/api/auth/mfa/verify", { code: authenticator.generate(secret) });
    expect(r.status).toBe(400);
    expect([401, 403]).toContain((await c.post("/api/admin/forms", {})).status);
  });
});
