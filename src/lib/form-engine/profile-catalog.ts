/**
 * Catalogue of student-profile paths that a form field may map to.
 * The mapping engine only reads these paths, and the form studio offers them
 * in a dropdown, so admins cannot map to arbitrary internal data.
 */

export type ProfileValueType = "string" | "number" | "date" | "enum" | "list" | "document";

export interface ProfilePathInfo {
  path: string;
  label: string;
  type: ProfileValueType;
  /** For lists: the child keys available on each item. */
  itemKeys?: string[];
  enumValues?: string[];
}

export const GENDERS = ["male", "female", "other", "prefer_not_to_say"] as const;
export const CATEGORIES = ["GEN", "EWS", "OBC_NCL", "SC", "ST"] as const;
export const STREAMS = ["science_pcm", "science_pcb", "science_pcmb", "commerce", "humanities", "other"] as const;
export const EXAMS = ["JEE_MAIN", "JEE_ADVANCED", "CUET_UG", "NEET_UG", "BITSAT", "VITEEE", "SRMJEEE", "MET", "CAT", "GATE", "CUET_PG", "OTHER"] as const;

export const PROFILE_CATALOG: ProfilePathInfo[] = [
  { path: "personal.full_name", label: "Full name", type: "string" },
  { path: "personal.date_of_birth", label: "Date of birth", type: "date" },
  { path: "personal.gender", label: "Gender", type: "enum", enumValues: [...GENDERS] },
  { path: "personal.nationality", label: "Nationality", type: "string" },
  { path: "personal.category", label: "Reservation category", type: "enum", enumValues: [...CATEGORIES] },
  { path: "personal.aadhaar_last4", label: "Aadhaar (last 4 digits)", type: "string" },
  { path: "contact.email", label: "Email", type: "string" },
  { path: "contact.phone", label: "Mobile number", type: "string" },
  { path: "contact.alt_phone", label: "Alternate mobile", type: "string" },
  { path: "address.line1", label: "Address line 1", type: "string" },
  { path: "address.line2", label: "Address line 2", type: "string" },
  { path: "address.city", label: "City", type: "string" },
  { path: "address.district", label: "District", type: "string" },
  { path: "address.state", label: "State", type: "string" },
  { path: "address.pincode", label: "PIN code", type: "string" },
  { path: "address.country", label: "Country", type: "string" },
  { path: "guardian.father_name", label: "Father's name", type: "string" },
  { path: "guardian.mother_name", label: "Mother's name", type: "string" },
  { path: "guardian.primary_name", label: "Primary guardian name", type: "string" },
  { path: "guardian.primary_relation", label: "Primary guardian relation", type: "string" },
  { path: "guardian.primary_phone", label: "Guardian mobile", type: "string" },
  { path: "guardian.primary_email", label: "Guardian email", type: "string" },
  { path: "guardian.primary_occupation", label: "Guardian occupation", type: "string" },
  { path: "guardian.annual_income", label: "Annual family income (₹)", type: "number" },
  { path: "class10.board", label: "Class 10 board", type: "string" },
  { path: "class10.school", label: "Class 10 school", type: "string" },
  { path: "class10.passing_year", label: "Class 10 passing year", type: "number" },
  { path: "class10.percentage", label: "Class 10 percentage", type: "number" },
  { path: "class10.cgpa", label: "Class 10 CGPA", type: "number" },
  { path: "class10.roll_number", label: "Class 10 roll number", type: "string" },
  { path: "class12.board", label: "Class 12 board", type: "string" },
  { path: "class12.school", label: "Class 12 school", type: "string" },
  { path: "class12.stream", label: "Class 12 stream", type: "enum", enumValues: [...STREAMS] },
  { path: "class12.passing_year", label: "Class 12 passing year", type: "number" },
  { path: "class12.result_status", label: "Class 12 result status", type: "enum", enumValues: ["passed", "awaited"] },
  { path: "class12.percentage", label: "Class 12 percentage", type: "number" },
  { path: "class12.pcm_percentage", label: "Class 12 PCM percentage (derived)", type: "number" },
  { path: "class12.roll_number", label: "Class 12 roll number", type: "string" },
  { path: "class12.subjects", label: "Class 12 subject-wise marks", type: "list", itemKeys: ["subject", "marks_obtained", "max_marks"] },
  { path: "exams", label: "Entrance examinations", type: "list", itemKeys: ["exam", "year", "roll_number", "score", "percentile", "rank"] },
  { path: "achievements", label: "Achievements", type: "list", itemKeys: ["kind", "title", "level", "year", "description"] },
];

const BY_PATH = new Map(PROFILE_CATALOG.map((p) => [p.path, p]));

/**
 * Accepts catalogue paths, plus selector paths on lists:
 *   exams[exam=JEE_MAIN].percentile
 *   class12.subjects[subject=Mathematics].marks_obtained
 */
export function isKnownProfilePath(path: string): boolean {
  if (BY_PATH.has(path)) return true;
  const m = /^([a-z0-9_.]+)\[([a-z_]+)=([A-Za-z0-9_ ]+)\]\.([a-z_]+)$/.exec(path);
  if (!m) return false;
  const list = BY_PATH.get(m[1]);
  return !!list && list.type === "list" && !!list.itemKeys?.includes(m[2]) && !!list.itemKeys?.includes(m[4]);
}

export function profilePathInfo(path: string): ProfilePathInfo | undefined {
  return BY_PATH.get(path);
}

/** Resolve a (possibly selector) path against a profile object. */
export function readProfilePath(profile: Record<string, unknown>, path: string): unknown {
  const sel = /^([a-z0-9_.]+)\[([a-z_]+)=([A-Za-z0-9_ ]+)\]\.([a-z_]+)$/.exec(path);
  if (sel) {
    const list = readPlain(profile, sel[1]);
    if (!Array.isArray(list)) return undefined;
    const matches = list.filter(
      (item) => item && typeof item === "object" && String((item as Record<string, unknown>)[sel[2]]) === sel[3],
    );
    // Ambiguous selector (two JEE Main attempts, say): do not guess.
    if (matches.length !== 1) return matches.length > 1 ? AMBIGUOUS : undefined;
    return (matches[0] as Record<string, unknown>)[sel[4]];
  }
  return readPlain(profile, path);
}

export const AMBIGUOUS = Symbol("ambiguous");

function readPlain(obj: Record<string, unknown>, path: string): unknown {
  let cur: unknown = obj;
  for (const key of path.split(".")) {
    if (cur === null || cur === undefined || typeof cur !== "object") return undefined;
    if (!Object.prototype.hasOwnProperty.call(cur, key)) return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}
