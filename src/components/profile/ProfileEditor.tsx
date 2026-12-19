"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Badge, Button, Card, CardHeader, Field, Input, Select } from "@/components/ui";
import { api } from "@/lib/client";
import { CATEGORIES, EXAMS, GENDERS, STREAMS } from "@/lib/form-engine/profile-catalog";

type Obj = Record<string, unknown> | null;
const STATES = ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Other"];
const BOARDS = ["CBSE", "CISCE", "NIOS", "STATE", "IB", "OTHER"];
const label = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const numOrNull = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));
const strOrNull = (v: FormDataEntryValue | null) => (v === null || String(v).trim() === "" ? null : String(v).trim());

type SaverMsg = { tone: "green" | "red"; text: string; key: string } | null;

function SaveMsg({ msg, k }: { msg: SaverMsg; k: string }) {
  if (msg?.key !== k) return null;
  return <span className={msg.tone === "green" ? "text-sm text-emerald-600" : "text-sm text-red-600"}>{msg.text}</span>;
}

function useSaver() {
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string; key: string } | null>(null);
  const router = useRouter();
  const run = async (key: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      setMsg({ tone: "green", text: "Saved", key });
      router.refresh();
    } catch (e) {
      setMsg({ tone: "red", text: (e as Error).message, key });
    }
  };
  return { msg, run };
}

export function ProfileEditor(props: { email: string; phone: string | null; phoneVerified: boolean; profile: Obj; class10: Obj; class12: Obj; exams: Obj[] | null; achievements: Obj[] | null }) {
  const p = props.profile ?? {};
  const { msg, run } = useSaver();
  const [subjects, setSubjects] = useState<{ subject: string; marks_obtained: number | string; max_marks: number | string }[]>(
    ((props.class12?.subjects as never[]) ?? []).length ? (props.class12!.subjects as never[]) : [{ subject: "", marks_obtained: "", max_marks: 100 }],
  );

  return (
    <div className="space-y-6">
      <SecurityCard email={props.email} phone={props.phone} verified={props.phoneVerified} />

      <Card>
        <CardHeader title="Personal & contact details" />
        <form
          className="grid gap-4 p-5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body: Record<string, unknown> = {};
            for (const k of ["fullName", "nationality", "addressLine1", "addressLine2", "city", "district", "state", "pincode", "fatherName", "motherName", "guardianName", "guardianRelation", "guardianPhone", "guardianEmail", "guardianOccupation", "altPhone", "aadhaarLast4"]) body[k] = strOrNull(f.get(k));
            body.fullName = String(f.get("fullName") ?? "");
            body.dateOfBirth = strOrNull(f.get("dateOfBirth"));
            body.gender = strOrNull(f.get("gender"));
            body.category = strOrNull(f.get("category"));
            body.annualIncome = numOrNull(f.get("annualIncome"));
            run("personal", () => api("/api/profile", { method: "PUT", body }));
          }}
        >
          <Field label="Full name" htmlFor="fullName" required><Input id="fullName" name="fullName" defaultValue={str(p.fullName)} required /></Field>
          <Field label="Date of birth" htmlFor="dateOfBirth"><Input id="dateOfBirth" name="dateOfBirth" type="date" defaultValue={str(p.dateOfBirth)} /></Field>
          <Field label="Gender" htmlFor="gender"><Select id="gender" name="gender" defaultValue={str(p.gender)}><option value="">—</option>{GENDERS.map((g) => <option key={g} value={g}>{label(g)}</option>)}</Select></Field>
          <Field label="Nationality" htmlFor="nationality"><Input id="nationality" name="nationality" defaultValue={str(p.nationality)} /></Field>
          <Field label="Reservation category" htmlFor="category" hint="Only shared with universities whose forms ask for it."><Select id="category" name="category" defaultValue={str(p.category)}><option value="">—</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c.replace("_", " ")}</option>)}</Select></Field>
          <Field label="Aadhaar (last 4 digits only)" htmlFor="aadhaarLast4" hint="We never store full Aadhaar numbers."><Input id="aadhaarLast4" name="aadhaarLast4" inputMode="numeric" maxLength={4} defaultValue={str(p.aadhaarLast4)} /></Field>
          <Field label="Alternate mobile" htmlFor="altPhone"><Input id="altPhone" name="altPhone" inputMode="tel" defaultValue={str(p.altPhone)} /></Field>
          <div className="sm:col-span-2 mt-2 border-t border-line pt-4 text-sm font-semibold">Address</div>
          <Field label="House / street" htmlFor="addressLine1"><Input id="addressLine1" name="addressLine1" defaultValue={str(p.addressLine1)} /></Field>
          <Field label="Locality" htmlFor="addressLine2"><Input id="addressLine2" name="addressLine2" defaultValue={str(p.addressLine2)} /></Field>
          <Field label="City / town" htmlFor="city"><Input id="city" name="city" defaultValue={str(p.city)} /></Field>
          <Field label="District" htmlFor="district"><Input id="district" name="district" defaultValue={str(p.district)} /></Field>
          <Field label="State" htmlFor="state"><Select id="state" name="state" defaultValue={str(p.state)}><option value="">—</option>{STATES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="PIN code" htmlFor="pincode"><Input id="pincode" name="pincode" inputMode="numeric" maxLength={6} defaultValue={str(p.pincode)} /></Field>
          <div className="sm:col-span-2 mt-2 border-t border-line pt-4 text-sm font-semibold">Parent / guardian</div>
          <Field label="Father's name" htmlFor="fatherName"><Input id="fatherName" name="fatherName" defaultValue={str(p.fatherName)} /></Field>
          <Field label="Mother's name" htmlFor="motherName"><Input id="motherName" name="motherName" defaultValue={str(p.motherName)} /></Field>
          <Field label="Primary guardian name" htmlFor="guardianName"><Input id="guardianName" name="guardianName" defaultValue={str(p.guardianName)} /></Field>
          <Field label="Relation" htmlFor="guardianRelation"><Input id="guardianRelation" name="guardianRelation" defaultValue={str(p.guardianRelation)} /></Field>
          <Field label="Guardian mobile" htmlFor="guardianPhone"><Input id="guardianPhone" name="guardianPhone" inputMode="tel" defaultValue={str(p.guardianPhone)} /></Field>
          <Field label="Guardian email" htmlFor="guardianEmail"><Input id="guardianEmail" name="guardianEmail" type="email" defaultValue={str(p.guardianEmail)} /></Field>
          <Field label="Guardian occupation" htmlFor="guardianOccupation"><Input id="guardianOccupation" name="guardianOccupation" defaultValue={str(p.guardianOccupation)} /></Field>
          <Field label="Annual family income (₹)" htmlFor="annualIncome"><Input id="annualIncome" name="annualIncome" type="number" min={0} defaultValue={str(p.annualIncome)} /></Field>
          <div className="flex items-center gap-3 sm:col-span-2"><Button>Save details</Button><SaveMsg msg={msg} k="personal" /></div>
        </form>
      </Card>

      <Card>
        <CardHeader title="Academic details" description="Class 10 and Class 12 records, including subject-wise marks." />
        <form
          className="space-y-6 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const rec = (pre: string) => ({ board: strOrNull(f.get(`${pre}board`)), school: strOrNull(f.get(`${pre}school`)), rollNumber: strOrNull(f.get(`${pre}roll`)), passingYear: numOrNull(f.get(`${pre}year`)), percentage: numOrNull(f.get(`${pre}pct`)), cgpa: numOrNull(f.get(`${pre}cgpa`)) });
            const subs = subjects.filter((s) => s.subject.trim()).map((s) => ({ subject: s.subject.trim(), marks_obtained: Number(s.marks_obtained), max_marks: Number(s.max_marks) }));
            run("acad", () => api("/api/profile/academics", { method: "PUT", body: { class10: rec("x_"), class12: { ...rec("xii_"), stream: strOrNull(f.get("xii_stream")), resultStatus: f.get("xii_status") ?? "passed", subjects: subs } } }));
          }}
        >
          {(["x_", "xii_"] as const).map((pre) => {
            const r = (pre === "x_" ? props.class10 : props.class12) ?? {};
            return (
              <fieldset key={pre} className="grid gap-4 sm:grid-cols-3">
                <legend className="mb-2 text-sm font-semibold">{pre === "x_" ? "Class 10" : "Class 12"}</legend>
                <Field label="Board" htmlFor={`${pre}board`}><Select id={`${pre}board`} name={`${pre}board`} defaultValue={str(r.board)}><option value="">—</option>{BOARDS.map((b) => <option key={b}>{b}</option>)}</Select></Field>
                <Field label="School" htmlFor={`${pre}school`}><Input id={`${pre}school`} name={`${pre}school`} defaultValue={str(r.school)} /></Field>
                <Field label="Roll number" htmlFor={`${pre}roll`}><Input id={`${pre}roll`} name={`${pre}roll`} defaultValue={str(r.rollNumber)} /></Field>
                <Field label="Passing year" htmlFor={`${pre}year`}><Input id={`${pre}year`} name={`${pre}year`} type="number" min={1990} max={2035} defaultValue={str(r.passingYear)} /></Field>
                <Field label="Percentage" htmlFor={`${pre}pct`}><Input id={`${pre}pct`} name={`${pre}pct`} type="number" step="0.01" min={0} max={100} defaultValue={str(r.percentage)} /></Field>
                <Field label="CGPA (if graded)" htmlFor={`${pre}cgpa`}><Input id={`${pre}cgpa`} name={`${pre}cgpa`} type="number" step="0.01" min={0} max={10} defaultValue={str(r.cgpa)} /></Field>
                {pre === "xii_" && (
                  <>
                    <Field label="Stream" htmlFor="xii_stream"><Select id="xii_stream" name="xii_stream" defaultValue={str(r.stream)}><option value="">—</option>{STREAMS.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select></Field>
                    <Field label="Result" htmlFor="xii_status"><Select id="xii_status" name="xii_status" defaultValue={str(r.resultStatus) || "passed"}><option value="passed">Declared</option><option value="awaited">Awaited</option></Select></Field>
                  </>
                )}
              </fieldset>
            );
          })}
          <div>
            <p className="mb-2 text-sm font-semibold">Class 12 subject-wise marks</p>
            <div className="space-y-2">
              {subjects.map((s, i) => (
                <div key={i} className="grid grid-cols-[1fr_90px_90px_auto] gap-2">
                  <Input aria-label="Subject" placeholder="Subject" value={s.subject} onChange={(e) => setSubjects(subjects.map((x, j) => (j === i ? { ...x, subject: e.target.value } : x)))} />
                  <Input aria-label="Marks obtained" type="number" placeholder="Marks" value={s.marks_obtained} onChange={(e) => setSubjects(subjects.map((x, j) => (j === i ? { ...x, marks_obtained: e.target.value } : x)))} />
                  <Input aria-label="Maximum marks" type="number" placeholder="Out of" value={s.max_marks} onChange={(e) => setSubjects(subjects.map((x, j) => (j === i ? { ...x, max_marks: e.target.value } : x)))} />
                  <Button type="button" variant="ghost" onClick={() => setSubjects(subjects.filter((_, j) => j !== i))} aria-label="Remove subject">✕</Button>
                </div>
              ))}
            </div>
            {subjects.length < 10 && <Button type="button" variant="secondary" className="mt-2" onClick={() => setSubjects([...subjects, { subject: "", marks_obtained: "", max_marks: 100 }])}>+ Add subject</Button>}
          </div>
          <div className="flex items-center gap-3"><Button>Save academic details</Button><SaveMsg msg={msg} k="acad" /></div>
        </form>
      </Card>

      <ListCard
        title="Entrance examinations"
        items={(props.exams ?? []).map((e) => ({ id: String(e!.id), title: label(String(e!.exam)), meta: [e!.year, e!.percentile != null ? `${e!.percentile} percentile` : null, e!.score != null ? `score ${e!.score}` : null, e!.rank != null ? `rank ${e!.rank}` : null].filter(Boolean).join(" · ") }))}
        deletePath="/api/profile/exams"
        onAdd={(f) => api("/api/profile/exams", { body: { exam: f.get("exam"), year: numOrNull(f.get("year")), rollNumber: strOrNull(f.get("rollNumber")), score: numOrNull(f.get("score")), percentile: numOrNull(f.get("percentile")), rank: numOrNull(f.get("rank")) } })}
        fields={
          <>
            <Field label="Exam" htmlFor="exam"><Select id="exam" name="exam" required>{EXAMS.map((x) => <option key={x} value={x}>{label(x)}</option>)}</Select></Field>
            <Field label="Year" htmlFor="year"><Input id="year" name="year" type="number" min={2015} max={2035} /></Field>
            <Field label="Roll / application no." htmlFor="rollNumber"><Input id="rollNumber" name="rollNumber" /></Field>
            <Field label="Score" htmlFor="score"><Input id="score" name="score" type="number" step="any" /></Field>
            <Field label="Percentile" htmlFor="percentile"><Input id="percentile" name="percentile" type="number" step="any" min={0} max={100} /></Field>
            <Field label="Rank" htmlFor="rank"><Input id="rank" name="rank" type="number" min={1} /></Field>
          </>
        }
      />

      <ListCard
        title="Achievements, sports and awards"
        items={(props.achievements ?? []).map((a) => ({ id: String(a!.id), title: String(a!.title), meta: [label(String(a!.kind)), a!.level ? label(String(a!.level)) : null, a!.year].filter(Boolean).join(" · ") }))}
        deletePath="/api/profile/achievements"
        onAdd={(f) => api("/api/profile/achievements", { body: { kind: f.get("kind"), title: f.get("title"), level: strOrNull(f.get("level")), year: numOrNull(f.get("year")), description: strOrNull(f.get("description")) } })}
        fields={
          <>
            <Field label="Type" htmlFor="kind"><Select id="kind" name="kind">{["extracurricular", "sports", "award", "certificate"].map((k) => <option key={k} value={k}>{label(k)}</option>)}</Select></Field>
            <Field label="Title" htmlFor="title"><Input id="title" name="title" required minLength={2} /></Field>
            <Field label="Level" htmlFor="level"><Select id="level" name="level"><option value="">—</option>{["school", "district", "state", "national", "international"].map((k) => <option key={k} value={k}>{label(k)}</option>)}</Select></Field>
            <Field label="Year" htmlFor="ayear"><Input id="ayear" name="year" type="number" min={2005} max={2035} /></Field>
            <div className="sm:col-span-2"><Field label="Description" htmlFor="description"><Input id="description" name="description" maxLength={1000} /></Field></div>
          </>
        }
      />
    </div>
  );
}

function ListCard({ title, items, fields, onAdd, deletePath }: { title: string; items: { id: string; title: string; meta: string }[]; fields: React.ReactNode; onAdd: (f: FormData) => Promise<unknown>; deletePath: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Card>
      <CardHeader title={title} action={<Button variant="secondary" onClick={() => setOpen(!open)}>{open ? "Cancel" : "+ Add"}</Button>} />
      {open && (
        <form
          className="grid gap-4 border-b border-line p-5 sm:grid-cols-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await onAdd(new FormData(e.currentTarget));
              setOpen(false);
              setErr(null);
              router.refresh();
            } catch (er) {
              setErr((er as Error).message);
            }
          }}
        >
          {fields}
          <div className="flex items-end gap-3"><Button>Add</Button>{err && <span className="text-sm text-red-600">{err}</span>}</div>
        </form>
      )}
      <ul className="divide-y divide-line">
        {items.length === 0 && <li className="px-5 py-4 text-sm text-muted">None added.</li>}
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between px-5 py-3 text-sm">
            <div><p className="font-medium">{i.title}</p><p className="text-muted">{i.meta}</p></div>
            <button className="text-xs text-red-600 hover:underline" onClick={async () => { await api(`${deletePath}/${i.id}`, { method: "DELETE" }); router.refresh(); }}>Remove</button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function SecurityCard({ email, phone, verified }: { email: string; phone: string | null; verified: boolean }) {
  const router = useRouter();
  const [stage, setStage] = useState<"idle" | "sent">("idle");
  const [num, setNum] = useState(phone ?? "");
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Card id="security">
      <CardHeader title="Account" />
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <div><p className="text-sm text-muted">Email</p><p className="font-medium">{email} <Badge tone="green">Verified</Badge></p></div>
        <div>
          <p className="text-sm text-muted">Mobile</p>
          {verified ? (
            <p className="font-medium">{phone} <Badge tone="green">Verified</Badge></p>
          ) : (
            <div className="mt-1 space-y-2">
              {err && <Alert tone="red">{err}</Alert>}
              {stage === "idle" ? (
                <div className="flex gap-2">
                  <Input aria-label="Mobile number" inputMode="numeric" maxLength={10} placeholder="10-digit mobile" value={num} onChange={(e) => setNum(e.target.value)} />
                  <Button onClick={async () => { try { await api("/api/auth/phone/send", { body: { phone: num } }); setStage("sent"); setErr(null); } catch (e) { setErr((e as Error).message); } }}>Send OTP</Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input aria-label="One-time code" inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />
                  <Button onClick={async () => { try { await api("/api/auth/phone/verify", { body: { code } }); router.refresh(); } catch (e) { setErr((e as Error).message); } }}>Verify</Button>
                </div>
              )}
              <p className="text-xs text-muted">Only verified numbers auto-fill university forms.</p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
