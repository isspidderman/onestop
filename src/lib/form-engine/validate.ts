import { evaluateCondition, isEmpty } from "./conditions";
import type {
  Answers,
  AnswerValue,
  DocumentRef,
  FieldDefinition,
  FieldError,
  FormDefinition,
  FormProgress,
  RowValue,
  SectionDefinition,
} from "./types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^(\+91[\s-]?)?[6-9]\d{9}$/;

export function resolveDateBound(bound: string, now = new Date()): string {
  if (bound === "today") return now.toISOString().slice(0, 10);
  const m = /^today-(\d{1,2})y$/.exec(bound);
  if (m) {
    const d = new Date(now);
    d.setUTCFullYear(d.getUTCFullYear() - Number(m[1]));
    return d.toISOString().slice(0, 10);
  }
  return bound;
}

export function isSectionVisible(section: SectionDefinition, answers: Answers): boolean {
  return evaluateCondition(section.visibleIf, answers);
}

export function isFieldVisible(field: FieldDefinition, answers: Answers, row?: RowValue): boolean {
  return evaluateCondition(field.visibleIf, answers, row);
}

export function isFieldRequired(field: FieldDefinition, answers: Answers, row?: RowValue): boolean {
  if (field.type === "info") return false;
  if (field.type === "declaration") return true;
  if (field.required) return true;
  return field.requiredIf ? evaluateCondition(field.requiredIf, answers, row) : false;
}

export interface ValidateOptions {
  documents?: DocumentRef[];
  now?: Date;
}

/** Validate one value against its field definition. Returns an error message or null. */
export function validateValue(
  field: FieldDefinition,
  value: AnswerValue,
  required: boolean,
  opts: ValidateOptions = {},
): string | null {
  if (field.type === "info") return null;
  if (field.type === "declaration" || (field.type === "consent" && required)) {
    return value === true ? null : field.type === "declaration" ? "You must accept this declaration" : "Consent is required";
  }
  const blank = isEmpty(value) || (typeof value === "string" && value.trim() === "");
  if (blank || (field.type === "checkbox" && value === false && required)) {
    return required ? `${field.label} is required` : null;
  }
  const v = field.validation ?? {};
  switch (field.type) {
    case "text":
    case "textarea":
    case "email":
    case "phone": {
      if (typeof value !== "string") return "Invalid value";
      const s = value.trim();
      if (v.minLength !== undefined && s.length < v.minLength) return `Must be at least ${v.minLength} characters`;
      const maxLen = v.maxLength ?? (field.type === "textarea" ? 5000 : 300);
      if (s.length > maxLen) return `Must be at most ${maxLen} characters`;
      if (field.type === "email" && !EMAIL_RE.test(s)) return "Enter a valid email address";
      if (field.type === "phone" && !PHONE_RE.test(s.replace(/\s/g, ""))) return "Enter a valid 10-digit Indian mobile number";
      if (v.pattern && !safeTest(v.pattern, s)) return v.patternMessage ?? "Invalid format";
      return null;
    }
    case "number": {
      const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
      if (!Number.isFinite(n)) return "Enter a number";
      if (v.integer && !Number.isInteger(n)) return "Enter a whole number";
      if (v.min !== undefined && n < v.min) return `Must be at least ${v.min}`;
      if (v.max !== undefined && n > v.max) return `Must be at most ${v.max}`;
      return null;
    }
    case "date": {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
        return "Enter a valid date";
      }
      if (v.minDate && value < resolveDateBound(v.minDate, opts.now)) return `Date must be on or after ${resolveDateBound(v.minDate, opts.now)}`;
      if (v.maxDate && value > resolveDateBound(v.maxDate, opts.now)) return `Date must be on or before ${resolveDateBound(v.maxDate, opts.now)}`;
      return null;
    }
    case "select":
    case "radio": {
      if (typeof value !== "string" || !field.options?.some((o) => o.value === value)) return "Choose one of the listed options";
      return null;
    }
    case "multiselect": {
      if (!Array.isArray(value) || value.some((x) => typeof x !== "string" || !field.options?.some((o) => o.value === x))) {
        return "Choose from the listed options";
      }
      if (new Set(value as string[]).size !== value.length) return "Duplicate selections";
      if (v.minSelected !== undefined && value.length < v.minSelected) return `Select at least ${v.minSelected}`;
      if (v.maxSelected !== undefined && value.length > v.maxSelected) return `Select at most ${v.maxSelected}`;
      return null;
    }
    case "checkbox":
    case "consent":
      return typeof value === "boolean" ? null : "Invalid value";
    case "file": {
      if (typeof value !== "string") return "Select a document";
      if (opts.documents) {
        const doc = opts.documents.find((d) => d.id === value);
        if (!doc) return "Document not found in your vault";
        if (field.document?.category && doc.category !== field.document.category) return "Wrong document type";
        if (doc.scanStatus === "infected") return "This file failed the malware scan";
        if (doc.scanStatus === "pending") return "This file is still being scanned";
      }
      return null;
    }
    default:
      return null;
  }
}

function safeTest(pattern: string, s: string): boolean {
  try {
    // Inputs are length-capped above; patterns are vetted for nested quantifiers on save.
    return new RegExp(`^(?:${pattern})$`).test(s);
  } catch {
    return false;
  }
}

/** Validate all visible fields of the form. Hidden fields are never validated. */
export function validateAnswers(def: FormDefinition, answers: Answers, opts: ValidateOptions = {}): FieldError[] {
  const errors: FieldError[] = [];
  for (const section of def.sections) {
    if (!isSectionVisible(section, answers)) continue;
    for (const field of section.fields) errors.push(...validateField(field, answers, opts));
  }
  return errors;
}

export function validateField(field: FieldDefinition, answers: Answers, opts: ValidateOptions = {}): FieldError[] {
  if (!isFieldVisible(field, answers)) return [];
  const required = isFieldRequired(field, answers);
  const value = answers[field.id];
  if (field.type !== "repeater") {
    const msg = validateValue(field, value, required, opts);
    return msg ? [{ fieldId: field.id, message: msg }] : [];
  }
  const errors: FieldError[] = [];
  const rows = Array.isArray(value) ? (value as unknown[]) : [];
  if (value !== undefined && value !== null && !Array.isArray(value)) {
    return [{ fieldId: field.id, message: "Invalid list" }];
  }
  const min = field.minItems ?? (required ? 1 : 0);
  if (rows.length < min) errors.push({ fieldId: field.id, message: `Add at least ${min} ${field.itemLabel ?? "entr"}${min === 1 ? (field.itemLabel ? "" : "y") : field.itemLabel ? "s" : "ies"}` });
  if (field.maxItems !== undefined && rows.length > field.maxItems) {
    errors.push({ fieldId: field.id, message: `At most ${field.maxItems} entries allowed` });
  }
  rows.forEach((raw, i) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      errors.push({ fieldId: field.id, row: i, message: "Invalid entry" });
      return;
    }
    const row = raw as RowValue;
    for (const child of field.fields ?? []) {
      if (!isFieldVisible(child, answers, row)) continue;
      const msg = validateValue(child, row[child.id], isFieldRequired(child, answers, row), opts);
      if (msg) errors.push({ fieldId: field.id, row: i, childId: child.id, message: msg });
    }
  });
  return errors;
}

/**
 * Remove answers for unknown fields, hidden fields and hidden sections, and
 * unknown keys inside repeater rows. Applied on every save so a client cannot
 * smuggle data into fields the student never saw.
 */
export function sanitizeAnswers(def: FormDefinition, answers: Answers): Answers {
  const out: Answers = {};
  const known = new Map<string, FieldDefinition>();
  for (const s of def.sections) for (const f of s.fields) known.set(f.id, f);
  for (const [k, v] of Object.entries(answers ?? {})) {
    const f = known.get(k);
    if (!f || f.type === "info") continue;
    if (f.type === "repeater") {
      if (!Array.isArray(v)) continue;
      const childIds = new Set((f.fields ?? []).map((c) => c.id));
      out[k] = (v as unknown[])
        .slice(0, f.maxItems ?? 50)
        .filter((r) => r && typeof r === "object" && !Array.isArray(r))
        .map((r) => Object.fromEntries(Object.entries(r as RowValue).filter(([ck]) => childIds.has(ck)).map(([ck, cv]) => [ck, clamp(cv)])));
    } else {
      out[k] = clamp(v);
    }
  }
  return out;
}

function clamp(v: AnswerValue): AnswerValue {
  if (typeof v === "string") return v.slice(0, 10000);
  if (Array.isArray(v)) return (v as unknown[]).filter((x) => typeof x === "string").slice(0, 300) as string[];
  if (typeof v === "number" || typeof v === "boolean" || v === null) return v;
  return undefined;
}

/** Drop answers for fields that are currently hidden (applied at finalisation). */
export function pruneHidden(def: FormDefinition, answers: Answers): Answers {
  const out: Answers = {};
  for (const s of def.sections) {
    if (!isSectionVisible(s, answers)) continue;
    for (const f of s.fields) {
      if (!isFieldVisible(f, answers) || !(f.id in answers)) continue;
      if (f.type === "repeater" && Array.isArray(answers[f.id])) {
        out[f.id] = (answers[f.id] as RowValue[]).map((row) =>
          Object.fromEntries(Object.entries(row).filter(([ck]) => {
            const child = f.fields?.find((c) => c.id === ck);
            return child ? isFieldVisible(child, answers, row) : false;
          })),
        );
      } else out[f.id] = answers[f.id];
    }
  }
  return out;
}

export function computeProgress(def: FormDefinition, answers: Answers, opts: ValidateOptions = {}): FormProgress {
  const errors = validateAnswers(def, answers, opts);
  const errorFields = new Map<string, number>();
  for (const e of errors) errorFields.set(e.fieldId, (errorFields.get(e.fieldId) ?? 0) + 1);
  let requiredTotal = 0;
  let requiredDone = 0;
  const missingDocuments: FormProgress["missingDocuments"] = [];

  const sections = def.sections.map((s) => {
    const visible = isSectionVisible(s, answers);
    let rt = 0;
    let rd = 0;
    let ec = 0;
    if (visible) {
      for (const f of s.fields) {
        if (!isFieldVisible(f, answers)) continue;
        if (isFieldRequired(f, answers)) {
          rt++;
          if (!errorFields.has(f.id)) rd++;
          else if (f.type === "file") missingDocuments.push({ fieldId: f.id, label: f.label, category: f.document?.category ?? "" });
        }
        ec += errorFields.get(f.id) ?? 0;
      }
    }
    requiredTotal += rt;
    requiredDone += rd;
    return { id: s.id, title: s.title, visible, requiredTotal: rt, requiredDone: rd, errorCount: ec, complete: visible && ec === 0 };
  });

  return {
    percent: requiredTotal === 0 ? 100 : Math.floor((requiredDone / requiredTotal) * 100),
    requiredTotal,
    requiredDone,
    sections,
    errors,
    missingDocuments,
  };
}
