import { describe, expect, it } from "vitest";
import {
  computeProgress,
  diffDefinitions,
  evaluateCondition,
  markStudentEdits,
  migrateAnswers,
  pruneHidden,
  sanitizeAnswers,
  syncWithProfile,
  validateAnswers,
  validateDefinition,
  type FormDefinition,
} from "@/lib/form-engine";
import { hashDefinition } from "@/lib/form-engine/hash";
import { aravalliBtechForm, konkanUgForm } from "@/lib/form-engine/samples";
import { ctx, docs, profile } from "./fixtures";

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

describe("definition validation", () => {
  it("accepts both sample forms (5 and 11 sections) without custom code", () => {
    expect(validateDefinition(aravalliBtechForm).ok).toBe(true);
    expect(validateDefinition(konkanUgForm).ok).toBe(true);
    expect(aravalliBtechForm.sections.length).toBe(5);
    expect(konkanUgForm.sections.length).toBe(11);
  });

  it("rejects duplicate field ids across sections", () => {
    const d = clone(aravalliBtechForm);
    d.sections[1].fields[0].id = "email";
    const r = validateDefinition(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.some((i) => i.message.includes("Duplicate field id"))).toBe(true);
  });

  it("rejects conditions referencing unknown fields or themselves", () => {
    const d = clone(aravalliBtechForm);
    d.sections[0].fields[0].visibleIf = { field: "does_not_exist", op: "truthy" };
    d.sections[0].fields[1].visibleIf = { field: "dob", op: "truthy" };
    const r = validateDefinition(d);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.issues.some((i) => i.message.includes("unknown field"))).toBe(true);
      expect(r.issues.some((i) => i.message.includes("itself"))).toBe(true);
    }
  });

  it("rejects mappings to paths outside the profile catalogue", () => {
    const d = clone(aravalliBtechForm);
    d.sections[0].fields[0].mapping = { source: "users.password_hash" };
    expect(validateDefinition(d).ok).toBe(false);
  });

  it("rejects select fields with no options, unknown keys and ReDoS-prone patterns", () => {
    const d = clone(aravalliBtechForm) as unknown as { sections: { fields: Record<string, unknown>[] }[] };
    d.sections[0].fields[5].options = [];
    expect(validateDefinition(d).ok).toBe(false);
    const d2 = clone(aravalliBtechForm) as unknown as { sections: { fields: Record<string, unknown>[] }[] };
    d2.sections[0].fields[0].onClick = "alert(1)";
    expect(validateDefinition(d2).ok).toBe(false);
    const d3 = clone(aravalliBtechForm);
    d3.sections[0].fields[0].validation = { pattern: "(a+)+" };
    expect(validateDefinition(d3).ok).toBe(false);
  });
});

describe("conditions", () => {
  it("evaluates nested all/any/not", () => {
    const c = { all: [{ field: "a", op: "eq" as const, value: "x" }, { not: { field: "b", op: "truthy" as const } }] };
    expect(evaluateCondition(c, { a: "x" })).toBe(true);
    expect(evaluateCondition(c, { a: "x", b: true })).toBe(false);
    expect(evaluateCondition({ any: [{ field: "n", op: "gte", value: 60 }] }, { n: "75" })).toBe(true);
    expect(evaluateCondition({ field: "n", op: "gt", value: 60 }, { n: "abc" })).toBe(false);
  });
  it("does not read inherited properties (prototype pollution)", () => {
    expect(evaluateCondition({ field: "constructor", op: "truthy" }, {})).toBe(false);
  });
});

describe("profile-to-form mapping", () => {
  it("auto-fills mapped fields with transforms and records provenance", () => {
    const r = syncWithProfile(aravalliBtechForm, {}, {}, ctx());
    expect(r.answers.candidate_name).toBe("ANANYA RAO KULKARNI");
    expect(r.answers.gender).toBe("F");
    expect(r.answers.dob).toBe("2008-04-12");
    expect(r.answers.xii_pcm).toBe(90.33);
    expect(r.answers.jee_percentile).toBe(97.12);
    expect(r.provenance.candidate_name.status).toBe("auto");
    expect(r.provenance.candidate_name.source).toBe("personal.full_name");
  });

  it("never maps one profile value into an unrelated field", () => {
    const r = syncWithProfile(aravalliBtechForm, {}, {}, ctx());
    expect(r.answers.x_percent).toBe(92.4); // class 10, not class 12
    expect(r.answers.email).toBe("ananya@example.com");
    expect(r.answers.mobile).toBe("9876543210");
    // Unmapped fields stay empty: nothing is invented.
    expect(r.answers.branch_pref).toBeUndefined();
    expect(r.answers.hostel).toBeUndefined();
    expect(r.answers.jee_appeared).toBeUndefined();
  });

  it("marks missing profile data as missing instead of inventing it", () => {
    const p = clone(profile) as Record<string, any>;
    delete p.personal.date_of_birth;
    const r = syncWithProfile(aravalliBtechForm, {}, {}, ctx(p));
    expect(r.answers.dob).toBeUndefined();
    expect(r.provenance.dob.status).toBe("missing");
  });

  it("marks a value it cannot convert as uncertain (gender option missing)", () => {
    const p = clone(profile) as Record<string, any>;
    p.personal.gender = "prefer_not_to_say";
    const r = syncWithProfile(aravalliBtechForm, {}, {}, ctx(p));
    expect(r.answers.gender).toBeUndefined();
    expect(r.provenance.gender.status).toBe("uncertain");
  });

  it("marks invalid profile values as uncertain (percentage > 100)", () => {
    const p = clone(profile) as Record<string, any>;
    p.class10.percentage = 492;
    const r = syncWithProfile(aravalliBtechForm, {}, {}, ctx(p));
    expect(r.answers.x_percent).toBeUndefined();
    expect(r.provenance.x_percent.status).toBe("uncertain");
  });

  it("refuses ambiguous selectors (two JEE Main attempts)", () => {
    const p = clone(profile) as Record<string, any>;
    p.exams.push({ exam: "JEE_MAIN", year: 2025, percentile: 91 });
    const r = syncWithProfile(aravalliBtechForm, {}, {}, ctx(p));
    expect(r.answers.jee_percentile).toBeUndefined();
    expect(r.provenance.jee_percentile.status).toBe("uncertain");
  });

  it("refuses to split a single-word name into a surname", () => {
    const p = clone(profile) as Record<string, any>;
    p.personal.full_name = "Ananya";
    const r = syncWithProfile(konkanUgForm, {}, {}, ctx(p));
    expect(r.answers.first_name).toBe("Ananya");
    expect(r.answers.surname).toBeUndefined();
    expect(r.provenance.surname.status).toBe("uncertain");
  });

  it("maps repeaters (subject-wise marks) row by row", () => {
    const r = syncWithProfile(konkanUgForm, {}, {}, ctx());
    expect(r.answers.subjects_12).toEqual([
      { subject: "Physics", obtained: 88, maximum: 100 },
      { subject: "Chemistry", obtained: 91, maximum: 100 },
      { subject: "Mathematics", obtained: 92, maximum: 100 },
      { subject: "English", obtained: 85, maximum: 100 },
      { subject: "Computer Science", obtained: 95, maximum: 100 },
    ]);
  });

  it("picks the newest clean document of the right category, never an infected one", () => {
    const r = syncWithProfile(aravalliBtechForm, {}, {}, ctx());
    expect(r.answers.photo).toBe("d-photo-new");
    expect(r.answers.x_marksheet).toBe("d-x");
    expect(r.answers.sign).toBeUndefined();
    expect(r.provenance.sign.status).toBe("missing");
  });

  it("never auto-accepts declarations or consents", () => {
    const r = syncWithProfile(aravalliBtechForm, {}, {}, ctx());
    expect(r.answers.truth_declaration).toBeUndefined();
    expect(r.answers.contact_consent).toBeUndefined();
  });

  it("keeps student edits and flags conflicts when the profile changes", () => {
    const first = syncWithProfile(aravalliBtechForm, {}, {}, ctx());
    const edited = { ...first.answers, email: "other@example.com" };
    const prov = markStudentEdits(first.answers, edited, first.provenance);
    expect(prov.email.status).toBe("edited");
    const second = syncWithProfile(aravalliBtechForm, edited, prov, ctx());
    expect(second.answers.email).toBe("other@example.com");
    expect(second.provenance.email.status).toBe("conflict");
    expect(second.provenance.email.profileValue).toBe("ananya@example.com");
  });

  it("refreshes untouched auto values after a profile update", () => {
    const first = syncWithProfile(aravalliBtechForm, {}, {}, ctx());
    const p = clone(profile) as Record<string, any>;
    p.contact.phone = "9123456789";
    const second = syncWithProfile(aravalliBtechForm, first.answers, first.provenance, ctx(p));
    expect(second.answers.mobile).toBe("9123456789");
    expect(second.provenance.mobile.status).toBe("auto");
  });

  it("does not modify the profile object", () => {
    const p = clone(profile);
    const before = JSON.stringify(p);
    syncWithProfile(konkanUgForm, {}, {}, ctx(p));
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe("validation and progress", () => {
  it("reports every missing required field; empty form is 0%", () => {
    const p = computeProgress(aravalliBtechForm, {});
    expect(p.percent).toBe(0);
    expect(p.errors.length).toBeGreaterThan(10);
  });

  it("conditional required fields only apply when visible", () => {
    const base = syncWithProfile(aravalliBtechForm, {}, {}, ctx()).answers;
    const noJee: Record<string, unknown> = { ...base, jee_appeared: "no" };
    delete noJee.jee_percentile;
    expect(validateAnswers(aravalliBtechForm, noJee as never, { documents: docs }).some((e) => e.fieldId === "jee_percentile")).toBe(false);
    const yesJee = { ...noJee, jee_appeared: "yes" };
    expect(validateAnswers(aravalliBtechForm, yesJee as never, { documents: docs }).some((e) => e.fieldId === "jee_percentile")).toBe(true);
  });

  it("cannot bypass validation with whitespace, wrong types or values outside options", () => {
    const errs = validateAnswers(aravalliBtechForm, {
      candidate_name: "   ",
      x_percent: "ninety",
      gender: "Z",
      branch_pref: ["CSE", "CSE"],
      truth_declaration: "true",
      email: "a@b",
      mobile: "12345",
    } as never);
    const ids = new Set(errs.map((e) => e.fieldId));
    for (const id of ["candidate_name", "x_percent", "gender", "branch_pref", "truth_declaration", "email", "mobile"]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("rejects documents that are not in the student's vault or are infected", () => {
    const errs = validateAnswers(aravalliBtechForm, { photo: "someone-elses-doc", sign: "d-bad" }, { documents: docs });
    expect(errs.find((e) => e.fieldId === "photo")?.message).toMatch(/not found/);
    expect(errs.find((e) => e.fieldId === "sign")?.message).toMatch(/malware/);
  });

  it("validates repeater rows and min items", () => {
    const errs = validateAnswers(konkanUgForm, { subjects_12: [{ subject: "Physics", obtained: -1 }] });
    expect(errs.some((e) => e.fieldId === "subjects_12" && e.row === undefined)).toBe(true);
    expect(errs.some((e) => e.childId === "obtained")).toBe(true);
    expect(errs.some((e) => e.childId === "maximum")).toBe(true);
  });

  it("a fully completed form reaches 100%", () => {
    const a = syncWithProfile(aravalliBtechForm, {}, {}, ctx()).answers;
    Object.assign(a, { jee_appeared: "yes", branch_pref: ["CSE"], hostel: "no", sign: "d-photo-old", truth_declaration: true, contact_consent: true, jee_scorecard: "d-x" });
    const relaxed = clone(aravalliBtechForm);
    relaxed.sections[3].fields[1].document = { category: "photograph" };
    relaxed.sections[3].fields[3].document = { category: "marksheet_10" };
    const p = computeProgress(relaxed, a, { documents: docs, now: new Date("2026-12-01") });
    expect(p.errors).toEqual([]);
    expect(p.percent).toBe(100);
  });
});

describe("answer sanitisation", () => {
  it("strips unknown keys, info fields, prototype keys and unknown repeater keys", () => {
    const s = sanitizeAnswers(konkanUgForm, {
      first_name: "A",
      is_admin: true,
      intro_info: "x",
      __proto__: { polluted: true },
      subjects_12: [{ subject: "Maths", injected: "x" }],
    } as never);
    expect(s).toEqual({ first_name: "A", subjects_12: [{ subject: "Maths" }] });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("prunes values of fields that became hidden before finalisation", () => {
    const a = { applicant_type: "indian", passport_no: "X1234567", category: "GEN" };
    const pruned = pruneHidden(konkanUgForm, a);
    expect(pruned.passport_no).toBeUndefined();
    expect(pruned.category).toBe("GEN");
  });
});

describe("versioning", () => {
  const v2 = (): FormDefinition => {
    const d = clone(aravalliBtechForm);
    d.sections[2].fields[0].options = d.sections[2].fields[0].options!.filter((o) => o.value !== "CE");
    d.sections[0].fields = d.sections[0].fields.filter((f) => f.id !== "state_of_domicile");
    d.sections[0].fields.push({ id: "aadhaar_last4", type: "text", label: "Aadhaar last 4 digits", required: true, validation: { pattern: "[0-9]{4}" } });
    d.sections[1].fields[1].label = "Class 10 percentage";
    return d;
  };

  it("diffs versions: added, removed, changed, breaking", () => {
    const d = diffDefinitions(aravalliBtechForm, v2());
    expect(d.fields.find((f) => f.fieldId === "state_of_domicile")?.kind).toBe("removed");
    expect(d.fields.find((f) => f.fieldId === "aadhaar_last4")?.kind).toBe("added");
    const pref = d.fields.find((f) => f.fieldId === "branch_pref");
    expect(pref?.properties).toContain("options");
    expect(pref?.breaking).toBe(true);
    expect(d.fields.find((f) => f.fieldId === "x_percent")?.properties).toEqual(["label"]);
    expect(diffDefinitions(aravalliBtechForm, aravalliBtechForm).fields).toEqual([]);
  });

  it("migrates draft answers safely: drops removed fields and withdrawn options, keeps the rest", () => {
    const answers = { state_of_domicile: "Goa", branch_pref: ["CE", "CSE"], hostel: "yes", x_percent: 90 };
    const r = migrateAnswers(aravalliBtechForm, v2(), answers, {});
    expect(r.answers).toEqual({ branch_pref: ["CSE"], hostel: "yes", x_percent: 90 });
    expect(r.dropped.map((d) => d.fieldId)).toEqual(["state_of_domicile"]);
  });

  it("a new version does not change the hash of the old one (old applications stay consistent)", () => {
    const h1 = hashDefinition(aravalliBtechForm);
    v2();
    expect(hashDefinition(aravalliBtechForm)).toBe(h1);
    expect(hashDefinition(v2())).not.toBe(h1);
  });
});
