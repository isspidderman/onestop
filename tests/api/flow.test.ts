import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, fileForm, lastOtp, loginAdmin, newStudent, PDF, PNG, pool, programmeId } from "./helpers";

/**
 * End-to-end API flow against a running server:
 * register -> verify -> profile -> vault -> application -> autosave -> finalise
 * -> pay (test gateway) -> official submission handoff -> admin verification.
 */
describe("student application journey", () => {
  let c: Client;
  let appId: string;
  let revision = 0;
  const phone = `9${String(Date.now()).slice(-9)}`;

  beforeAll(async () => {
    ({ c } = await newStudent("flow"));
  });
  afterAll(async () => {
    await pool.end();
  });

  it("verifies a mobile number by OTP", async () => {
    expect((await c.post("/api/auth/phone/send", { phone })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 200));
    expect((await c.post("/api/auth/phone/verify", { code: "000000" })).status).toBe(400);
    const ok = await c.post("/api/auth/phone/verify", { code: lastOtp(phone) });
    expect(ok.status).toBe(200);
  });

  it("builds the profile once", async () => {
    const p = await c.put("/api/profile", { fullName: "Riya Sen", dateOfBirth: "2008-03-01", gender: "female", nationality: "Indian", category: "GEN", addressLine1: "4 Park St", city: "Kolkata", state: "West Bengal", pincode: "700016", fatherName: "Amit Sen", motherName: "Rina Sen", guardianPhone: "9830000000" });
    expect(p.status).toBe(200);
    const a = await c.put("/api/profile/academics", {
      class10: { board: "CISCE", passingYear: 2024, percentage: 91 },
      class12: { board: "CISCE", stream: "science_pcm", resultStatus: "passed", percentage: 89, passingYear: 2026, subjects: [{ subject: "Physics", marks_obtained: 85, max_marks: 100 }, { subject: "Chemistry", marks_obtained: 88, max_marks: 100 }, { subject: "Mathematics", marks_obtained: 95, max_marks: 100 }] },
    });
    expect(a.status).toBe(200);
    expect((await c.post("/api/profile/exams", { exam: "JEE_MAIN", year: 2026, percentile: 95.5 })).status).toBe(200);
  });

  it("uploads documents to the private vault", async () => {
    for (const [cat, buf, name] of [["photograph", PNG, "me.png"], ["signature", PNG, "sig.png"], ["marksheet_10", PDF, "x.pdf"], ["entrance_scorecard", PDF, "jee.pdf"]] as const) {
      const r = await c.post("/api/documents", undefined, { form: fileForm(buf, name, cat) });
      expect(r.status, r.text).toBe(200);
    }
  });

  it("creates an application whose form is auto-filled from the profile", async () => {
    const pid = await programmeId("aravalli-institute-of-technology-demo", "B.Tech Computer Science & Engineering");
    const r = await c.post("/api/applications", { programmeId: pid });
    expect(r.status, r.text).toBe(201);
    appId = r.json.id;
    expect(r.json.mapping.auto).toBeGreaterThan(8);
    const dup = await c.post("/api/applications", { programmeId: pid });
    expect(dup.status).toBe(409);
    const w = await c.get(`/api/applications/${appId}`);
    expect(w.json.answers.candidate_name).toBe("RIYA SEN");
    expect(w.json.answers.mobile).toBe(phone);
    expect(w.json.answers.xii_pcm).toBe(89.33);
    expect(w.json.provenance.candidate_name.status).toBe("auto");
    expect(w.json.answers.branch_pref).toBeUndefined();
    revision = w.json.revision;
  });

  it("refuses to finalise while required answers are missing", async () => {
    expect((await c.post(`/api/applications/${appId}/finalize`)).status).toBe(409);
  });

  it("autosaves, strips injected keys, and rejects stale revisions", async () => {
    const w = await c.get(`/api/applications/${appId}`);
    const answers = { ...w.json.answers, jee_appeared: "yes", branch_pref: ["CSE", "AIML"], hostel: "yes", truth_declaration: true, contact_consent: true, is_admin: true, __proto__: { x: 1 } };
    const r = await c.put(`/api/applications/${appId}/answers`, { answers, revision });
    expect(r.status, r.text).toBe(200);
    expect(r.json.answers.is_admin).toBeUndefined();
    expect(r.json.status).toBe("ready_for_review");
    const stale = await c.put(`/api/applications/${appId}/answers`, { answers, revision });
    expect(stale.status).toBe(409);
    revision = r.json.revision;
  });

  it("finalises with an immutable snapshot and locks editing", async () => {
    const f = await c.post(`/api/applications/${appId}/finalize`);
    expect(f.status, f.text).toBe(200);
    const edit = await c.put(`/api/applications/${appId}/answers`, { answers: {}, revision: revision + 1 });
    expect(edit.status).toBe(409);
    const snap = await pool.query("select id from application_snapshots where application_id = $1", [appId]);
    expect(snap.rowCount).toBe(1);
    await expect(pool.query("update application_snapshots set answers = '{}' where application_id = $1", [appId])).rejects.toThrow(/append-only/);
  });

  it("later profile edits do not change the finalised snapshot", async () => {
    await c.put("/api/profile", { fullName: "Riya Changed Sen" });
    const snap = await pool.query("select answers from application_snapshots where application_id = $1", [appId]);
    expect(snap.rows[0].answers.candidate_name).toBe("RIYA SEN");
  });

  it("charges exactly ₹20 decided by the server, once", async () => {
    const o1 = await c.post(`/api/applications/${appId}/checkout`, { amount: 1 });
    expect(o1.status, o1.text).toBe(200);
    expect(o1.json.amountPaise).toBe(2000);
    const o2 = await c.post(`/api/applications/${appId}/checkout`);
    expect(o2.json.orderId).toBe(o1.json.orderId); // reused, no duplicate order
    const forged = await c.post("/api/payments/verify", { orderId: o1.json.orderId, paymentId: "pay_fake", signature: "a".repeat(64) });
    expect(forged.status).toBe(400);
    const pay = await c.post("/api/payments/mock-pay", { orderId: o1.json.orderId });
    const v = await c.post("/api/payments/verify", { orderId: o1.json.orderId, paymentId: pay.json.paymentId, signature: pay.json.signature });
    expect(v.status, v.text).toBe(200);
    const replay = await c.post("/api/payments/verify", { orderId: o1.json.orderId, paymentId: pay.json.paymentId, signature: pay.json.signature });
    expect(replay.json.alreadyProcessed).toBe(true);
    const again = await c.post(`/api/applications/${appId}/checkout`);
    expect(again.status).toBe(409);
    const w = await c.get(`/api/applications/${appId}`);
    expect(w.json.application.status).toBe("awaiting_official_submission");
    const receipts = await pool.query("select r.data from receipts r join payments p on p.id = r.payment_id where p.application_id = $1", [appId]);
    expect(receipts.rowCount).toBe(1);
    expect(receipts.rows[0].data.totalPaise).toBe(2000);
  });

  it("records the official submission with evidence levels", async () => {
    const r = await c.post(`/api/applications/${appId}/submission`, { officialReference: "AIT-2027-000123" });
    expect(r.status, r.text).toBe(200);
    const up = await c.post("/api/documents", undefined, { form: fileForm(PDF, "ack.pdf", "application_acknowledgement") });
    const a = await c.post(`/api/applications/${appId}/acknowledgement`, { documentId: up.json.document.id });
    expect(a.status, a.text).toBe(200);
    const ev = await pool.query("select to_status, evidence from application_events where application_id = $1 order by created_at", [appId]);
    const map = Object.fromEntries(ev.rows.map((x) => [x.to_status, x.evidence]));
    expect(map.student_reported_submitted).toBe("student_reported");
    expect(map.submission_proof_uploaded).toBe("document_supported");
  });

  it("only a university-confirmed admin action can mark it verified or accepted", async () => {
    const admin = await loginAdmin();
    const bad = await admin.post(`/api/admin/applications/${appId}/status`, { to: "accepted", note: "Email from admissions office" });
    expect(bad.status).toBe(409); // must be university_verified first
    const ok = await admin.post(`/api/admin/applications/${appId}/status`, { to: "university_verified", note: "Email from admissions@example.com dated today" });
    expect(ok.status, ok.text).toBe(200);
    const notes = await c.get("/api/notifications");
    expect(notes.json.notifications.some((n: { kind: string }) => n.kind === "application_status")).toBe(true);
  });
});
