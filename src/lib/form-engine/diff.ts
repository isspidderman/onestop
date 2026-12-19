import type { Answers, FieldDefinition, FormDefinition, Provenance } from "./types";

export type ChangeKind = "added" | "removed" | "changed" | "moved";

export interface FieldChange {
  kind: ChangeKind;
  fieldId: string;
  sectionId: string;
  label: string;
  /** Property names that changed (for "changed"). */
  properties?: string[];
  fromSection?: string;
  breaking?: boolean;
}

export interface SectionChange {
  kind: ChangeKind;
  sectionId: string;
  title: string;
  properties?: string[];
}

export interface FormDiff {
  sections: SectionChange[];
  fields: FieldChange[];
  breakingCount: number;
}

const COMPARED_PROPS: (keyof FieldDefinition)[] = [
  "type",
  "label",
  "description",
  "placeholder",
  "required",
  "requiredIf",
  "defaultValue",
  "validation",
  "visibleIf",
  "options",
  "mapping",
  "document",
  "content",
  "fields",
  "minItems",
  "maxItems",
];

const j = (v: unknown) => JSON.stringify(v ?? null);

function indexFields(def: FormDefinition) {
  const m = new Map<string, { field: FieldDefinition; sectionId: string }>();
  for (const s of def.sections) for (const f of s.fields) m.set(f.id, { field: f, sectionId: s.id });
  return m;
}

/** Compare two form versions: used by the studio's version comparison tool. */
export function diffDefinitions(a: FormDefinition, b: FormDefinition): FormDiff {
  const sections: SectionChange[] = [];
  const aS = new Map(a.sections.map((s) => [s.id, s]));
  const bS = new Map(b.sections.map((s) => [s.id, s]));
  for (const [id, s] of aS) if (!bS.has(id)) sections.push({ kind: "removed", sectionId: id, title: s.title });
  for (const [id, s] of bS) {
    const old = aS.get(id);
    if (!old) sections.push({ kind: "added", sectionId: id, title: s.title });
    else {
      const props = (["title", "description", "visibleIf"] as const).filter((p) => j(old[p]) !== j(s[p]));
      if (props.length) sections.push({ kind: "changed", sectionId: id, title: s.title, properties: props });
    }
  }
  const aOrder = a.sections.map((s) => s.id).filter((id) => bS.has(id));
  const bOrder = b.sections.map((s) => s.id).filter((id) => aS.has(id));
  if (j(aOrder) !== j(bOrder)) sections.push({ kind: "moved", sectionId: "*", title: "Section order changed" });

  const fields: FieldChange[] = [];
  const aF = indexFields(a);
  const bF = indexFields(b);
  for (const [id, { field, sectionId }] of aF) {
    if (!bF.has(id)) fields.push({ kind: "removed", fieldId: id, sectionId, label: field.label, breaking: true });
  }
  for (const [id, { field, sectionId }] of bF) {
    const old = aF.get(id);
    if (!old) {
      fields.push({ kind: "added", fieldId: id, sectionId, label: field.label, breaking: !!field.required });
      continue;
    }
    const props = COMPARED_PROPS.filter((p) => j(old.field[p]) !== j(field[p]));
    if (props.length) {
      const breaking =
        props.includes("type") ||
        (props.includes("required") && !!field.required) ||
        props.includes("options") ||
        props.includes("validation") ||
        props.includes("fields");
      fields.push({ kind: "changed", fieldId: id, sectionId, label: field.label, properties: props as string[], breaking });
    }
    if (old.sectionId !== sectionId) fields.push({ kind: "moved", fieldId: id, sectionId, fromSection: old.sectionId, label: field.label });
  }
  return { sections, fields, breakingCount: fields.filter((f) => f.breaking).length };
}

export interface MigrationReport {
  answers: Answers;
  provenance: Provenance;
  carried: string[];
  dropped: { fieldId: string; reason: string }[];
}

/**
 * Move a DRAFT application's answers onto a newer form version.
 * Finalised applications are never migrated: they keep their pinned version
 * and immutable snapshot. Answers are carried only when the field still exists
 * with the same type, and option values still exist.
 */
export function migrateAnswers(from: FormDefinition, to: FormDefinition, answers: Answers, provenance: Provenance): MigrationReport {
  const aF = indexFields(from);
  const bF = indexFields(to);
  const out: Answers = {};
  const prov: Provenance = {};
  const carried: string[] = [];
  const dropped: MigrationReport["dropped"] = [];
  for (const [id, value] of Object.entries(answers)) {
    const oldF = aF.get(id);
    const newF = bF.get(id);
    if (!newF) {
      dropped.push({ fieldId: id, reason: "Field removed in the new version" });
      continue;
    }
    if (!oldF || oldF.field.type !== newF.field.type) {
      dropped.push({ fieldId: id, reason: "Field type changed" });
      continue;
    }
    const opts = newF.field.options?.map((o) => o.value);
    if (opts && (newF.field.type === "select" || newF.field.type === "radio") && typeof value === "string" && !opts.includes(value)) {
      dropped.push({ fieldId: id, reason: "Previous option no longer offered" });
      continue;
    }
    if (opts && newF.field.type === "multiselect" && Array.isArray(value)) {
      out[id] = (value as string[]).filter((v) => opts.includes(v));
    } else out[id] = value;
    if (provenance[id]) prov[id] = provenance[id];
    carried.push(id);
  }
  return { answers: out, provenance: prov, carried, dropped };
}
