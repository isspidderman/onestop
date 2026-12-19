import { isEmpty } from "./conditions";
import { AMBIGUOUS, readProfilePath } from "./profile-catalog";
import { applyTransforms, TransformError } from "./transforms";
import { validateValue } from "./validate";
import type {
  Answers,
  AnswerValue,
  FieldDefinition,
  FieldProvenance,
  FormDefinition,
  MappingContext,
  Provenance,
  RowValue,
} from "./types";

export interface MappingResult {
  answers: Answers;
  provenance: Provenance;
  summary: { auto: number; missing: number; uncertain: number; conflict: number; manual: number };
}

type Resolved =
  | { kind: "value"; value: AnswerValue }
  | { kind: "missing" }
  | { kind: "uncertain"; reason: string; raw?: unknown };

/** Resolve one field's mapped value from the profile, never inventing anything. */
export function resolveMappedValue(field: FieldDefinition, ctx: MappingContext): Resolved {
  if (field.type === "file" && field.document?.category) {
    const docs = ctx.documents
      .filter((d) => d.category === field.document!.category && d.scanStatus !== "infected")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!docs.length) return { kind: "missing" };
    return { kind: "value", value: docs[0].id };
  }
  if (!field.mapping) return { kind: "missing" };

  let raw = readProfilePath(ctx.profile, field.mapping.source);
  if (raw === AMBIGUOUS) {
    return { kind: "uncertain", reason: "More than one matching record in your profile. Please choose manually." };
  }
  if (raw === undefined || raw === null || raw === "") return { kind: "missing" };

  try {
    raw = applyTransforms(raw, field.mapping.transforms);
  } catch (e) {
    return { kind: "uncertain", reason: e instanceof TransformError ? e.message : "Could not convert value", raw };
  }

  const value = coerceForField(field, raw);
  if (value === undefined) {
    return { kind: "uncertain", reason: `Profile value does not fit a ${field.type} field`, raw };
  }
  const err = validateValue(field, value, false);
  if (err) return { kind: "uncertain", reason: `Profile value rejected: ${err}`, raw };
  return { kind: "value", value };
}

/** Type-check and coerce a profile value for a field. undefined = incompatible. */
function coerceForField(field: FieldDefinition, raw: unknown): AnswerValue {
  switch (field.type) {
    case "number": {
      const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
      return Number.isFinite(n) ? n : undefined;
    }
    case "date":
      return typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : undefined;
    case "checkbox":
    case "consent":
    case "declaration":
      // Never auto-accept declarations or consents on a student's behalf.
      return undefined;
    case "select":
    case "radio": {
      const s = String(raw);
      // Accept exact value, or a case-insensitive match on value/label (only if unique).
      const exact = field.options?.find((o) => o.value === s);
      if (exact) return exact.value;
      const loose = field.options?.filter((o) => o.value.toLowerCase() === s.toLowerCase() || o.label.toLowerCase() === s.toLowerCase());
      return loose && loose.length === 1 ? loose[0].value : undefined;
    }
    case "multiselect":
      return Array.isArray(raw) && raw.every((x) => typeof x === "string") ? (raw as string[]) : undefined;
    case "text":
    case "textarea":
    case "email":
    case "phone":
      return typeof raw === "string" || typeof raw === "number" ? String(raw) : undefined;
    default:
      return undefined;
  }
}

function mapRepeater(field: FieldDefinition, ctx: MappingContext): Resolved {
  if (!field.mapping) return { kind: "missing" };
  const list = readProfilePath(ctx.profile, field.mapping.source);
  if (!Array.isArray(list) || list.length === 0) return { kind: "missing" };
  const rows: RowValue[] = [];
  let uncertain = false;
  for (const item of list.slice(0, field.maxItems ?? 50)) {
    const row: RowValue = {};
    for (const child of field.fields ?? []) {
      if (!child.mapping) continue;
      const r = resolveMappedValue(child, { ...ctx, profile: (item ?? {}) as Record<string, unknown> });
      if (r.kind === "value") row[child.id] = r.value;
      else if (r.kind === "uncertain") uncertain = true;
    }
    rows.push(row);
  }
  return uncertain
    ? { kind: "uncertain", reason: "Some entries could not be mapped automatically; please review each row.", raw: rows }
    : { kind: "value", value: rows };
}

function sameValue(a: AnswerValue, b: AnswerValue): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * Synchronise a form's answers with the student's profile.
 *
 * Rules (deliberately conservative):
 *  - Empty answer + profile value -> fill, status "auto".
 *  - No profile value -> leave empty, status "missing" (manual entry needed).
 *  - Value we cannot map safely -> leave empty, status "uncertain" + reason.
 *  - Answer was auto-filled and untouched, profile changed -> refresh with the new value.
 *  - Student typed or edited the answer and it now differs from the profile ->
 *    keep the student's value, status "conflict" with the profile value shown.
 *  - Declarations and consents are never auto-filled.
 *  - The profile itself is never modified.
 */
export function syncWithProfile(
  def: FormDefinition,
  answers: Answers,
  provenance: Provenance,
  ctx: MappingContext,
  now = new Date().toISOString(),
): MappingResult {
  const nextAnswers: Answers = { ...answers };
  const nextProv: Provenance = { ...provenance };
  const summary = { auto: 0, missing: 0, uncertain: 0, conflict: 0, manual: 0 };

  for (const section of def.sections) {
    for (const field of section.fields) {
      const mappable = !!field.mapping || (field.type === "file" && !!field.document?.category);
      if (!mappable || field.type === "info") continue;

      const prev = provenance[field.id];
      const current = answers[field.id];
      const resolved = field.type === "repeater" ? mapRepeater(field, ctx) : resolveMappedValue(field, ctx);
      const source = field.mapping?.source ?? (field.document ? `documents.${field.document.category}` : undefined);
      const studentOwned = prev?.status === "manual" || prev?.status === "edited" || prev?.status === "conflict";

      let p: FieldProvenance;
      if (resolved.kind === "value") {
        if (isEmpty(current) && !studentOwned) {
          nextAnswers[field.id] = resolved.value;
          p = { status: "auto", source, profileValue: resolved.value, syncedAt: now };
        } else if (sameValue(current, resolved.value)) {
          p = { status: "auto", source, profileValue: resolved.value, syncedAt: now };
        } else if (prev?.status === "auto" && sameValue(current, prev.profileValue)) {
          // Untouched auto value, profile has since changed: refresh it.
          nextAnswers[field.id] = resolved.value;
          p = { status: "auto", source, profileValue: resolved.value, syncedAt: now, reason: "Updated from your profile" };
        } else if (isEmpty(current)) {
          // Student cleared an auto-filled value on purpose: respect that.
          p = { status: prev?.status ?? "manual", source, profileValue: resolved.value, syncedAt: now };
        } else {
          p = {
            status: "conflict",
            source,
            profileValue: resolved.value,
            syncedAt: now,
            reason: "Your answer here differs from your profile",
          };
        }
      } else if (resolved.kind === "missing") {
        p = isEmpty(current)
          ? { status: "missing", source, syncedAt: now, reason: "Not in your profile yet" }
          : { status: prev?.status === "auto" ? "manual" : (prev?.status ?? "manual"), source, syncedAt: now };
        if (prev?.status === "auto" && sameValue(current, prev.profileValue)) {
          // Value was auto-filled but has since been removed from the profile: keep it, flag it.
          p = { status: "conflict", source, syncedAt: now, reason: "This value is no longer in your profile" };
        }
      } else {
        p = isEmpty(current)
          ? { status: "uncertain", source, syncedAt: now, reason: resolved.reason }
          : { status: prev?.status && prev.status !== "uncertain" ? prev.status : "manual", source, syncedAt: now };
      }
      nextProv[field.id] = p;
      if (p.status === "auto") summary.auto++;
      else if (p.status === "missing") summary.missing++;
      else if (p.status === "uncertain") summary.uncertain++;
      else if (p.status === "conflict") summary.conflict++;
      else summary.manual++;
    }
  }
  return { answers: nextAnswers, provenance: nextProv, summary };
}

/**
 * Update provenance after the student changes answers in the UI.
 * Auto values that are changed become "edited"; new values on unmapped or
 * missing fields become "manual".
 */
export function markStudentEdits(prevAnswers: Answers, nextAnswers: Answers, provenance: Provenance): Provenance {
  const out: Provenance = { ...provenance };
  for (const [k, v] of Object.entries(nextAnswers)) {
    if (sameValue(prevAnswers[k], v)) continue;
    const p = out[k];
    if (!p) out[k] = { status: "manual" };
    else if (p.status === "auto" || p.status === "conflict") {
      out[k] = sameValue(v, p.profileValue) ? { ...p, status: "auto", reason: undefined } : { ...p, status: "edited", reason: undefined };
    } else if (p.status === "missing" || p.status === "uncertain") out[k] = { ...p, status: "manual", reason: undefined };
  }
  return out;
}
