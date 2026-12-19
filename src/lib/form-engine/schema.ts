import { z } from "zod";
import { conditionRefs } from "./conditions";
import { isKnownProfilePath, profilePathInfo } from "./profile-catalog";
import type { Condition, FieldDefinition, FormDefinition } from "./types";

const ID = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,63}$/, "IDs must be lower_snake_case, start with a letter, max 64 chars");

const primitive = z.union([z.string().max(500), z.number(), z.boolean(), z.null()]);

const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(conditionSchema).min(1).max(20) }).strict(),
    z.object({ any: z.array(conditionSchema).min(1).max(20) }).strict(),
    z.object({ not: conditionSchema }).strict(),
    z
      .object({
        field: ID,
        op: z.enum(["eq", "neq", "in", "notIn", "gt", "gte", "lt", "lte", "truthy", "falsy", "contains"]),
        value: z.union([primitive, z.array(primitive).max(100)]).optional(),
      })
      .strict(),
  ]),
);

const transformSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("uppercase") }),
  z.object({ kind: z.literal("lowercase") }),
  z.object({ kind: z.literal("trim") }),
  z.object({ kind: z.literal("to_number") }),
  z.object({ kind: z.literal("to_string") }),
  z.object({ kind: z.literal("round"), decimals: z.number().int().min(0).max(4) }),
  z.object({ kind: z.literal("date_format"), format: z.enum(["DD/MM/YYYY", "YYYY-MM-DD", "MM/DD/YYYY"]) }),
  z.object({ kind: z.literal("year_from_date") }),
  z.object({
    kind: z.literal("map_values"),
    map: z.record(z.string().max(100), z.string().max(200)),
    strict: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("cgpa_to_percentage"), factor: z.number().min(1).max(20) }),
  z.object({ kind: z.literal("first_word") }),
  z.object({ kind: z.literal("last_words") }),
]);

const validationSchema = z
  .object({
    min: z.number().optional(),
    max: z.number().optional(),
    integer: z.boolean().optional(),
    minLength: z.number().int().min(0).max(10000).optional(),
    maxLength: z.number().int().min(1).max(10000).optional(),
    pattern: z.string().max(200).optional(),
    patternMessage: z.string().max(200).optional(),
    minDate: z.string().regex(/^(\d{4}-\d{2}-\d{2}|today|today-\d{1,2}y)$/).optional(),
    maxDate: z.string().regex(/^(\d{4}-\d{2}-\d{2}|today|today-\d{1,2}y)$/).optional(),
    minSelected: z.number().int().min(0).optional(),
    maxSelected: z.number().int().min(1).optional(),
  })
  .strict();

const baseField = {
  id: ID,
  label: z.string().min(1).max(300),
  description: z.string().max(1000).optional(),
  placeholder: z.string().max(200).optional(),
  required: z.boolean().optional(),
  requiredIf: conditionSchema.optional(),
  defaultValue: z.union([primitive, z.array(z.string().max(200)).max(100)]).optional(),
  validation: validationSchema.optional(),
  visibleIf: conditionSchema.optional(),
  options: z
    .array(z.object({ value: z.string().min(1).max(100), label: z.string().min(1).max(200) }).strict())
    .max(300)
    .optional(),
  mapping: z
    .object({ source: z.string().max(120), transforms: z.array(transformSchema).max(5).optional() })
    .strict()
    .optional(),
  document: z
    .object({
      category: z.string().max(60),
      accept: z.array(z.string().max(100)).max(10).optional(),
      maxSizeMb: z.number().min(0.1).max(25).optional(),
    })
    .strict()
    .optional(),
  content: z.string().max(5000).optional(),
  minItems: z.number().int().min(0).max(50).optional(),
  maxItems: z.number().int().min(1).max(50).optional(),
  itemLabel: z.string().max(60).optional(),
};

const fieldType = z.enum([
  "text",
  "textarea",
  "email",
  "phone",
  "number",
  "date",
  "select",
  "radio",
  "checkbox",
  "multiselect",
  "file",
  "info",
  "declaration",
  "consent",
  "repeater",
]);

const childFieldSchema = z.object({ ...baseField, type: fieldType.exclude(["repeater"]) }).strict();
const fieldSchema = z
  .object({ ...baseField, type: fieldType, fields: z.array(childFieldSchema).max(30).optional() })
  .strict();

export const formDefinitionSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string().min(1).max(200),
    description: z.string().max(2000).optional(),
    sections: z
      .array(
        z
          .object({
            id: ID,
            title: z.string().min(1).max(200),
            description: z.string().max(2000).optional(),
            visibleIf: conditionSchema.optional(),
            fields: z.array(fieldSchema).max(100),
          })
          .strict(),
      )
      .min(1)
      .max(30),
  })
  .strict();

export interface DefinitionIssue {
  path: string;
  message: string;
}

/**
 * Structural (zod) + semantic validation of a form definition. Run on every
 * studio save and again before publishing.
 */
export function validateDefinition(input: unknown): { ok: true; definition: FormDefinition } | { ok: false; issues: DefinitionIssue[] } {
  const parsed = formDefinitionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    };
  }
  const def = parsed.data as FormDefinition;
  const issues: DefinitionIssue[] = [];
  const sectionIds = new Set<string>();
  const topIds = new Map<string, FieldDefinition>();

  for (const s of def.sections) {
    if (sectionIds.has(s.id)) issues.push({ path: `sections.${s.id}`, message: `Duplicate section id "${s.id}"` });
    sectionIds.add(s.id);
    for (const f of s.fields) {
      if (topIds.has(f.id)) issues.push({ path: `${s.id}.${f.id}`, message: `Duplicate field id "${f.id}"` });
      topIds.set(f.id, f);
    }
  }

  const checkField = (f: FieldDefinition, where: string, scope: Set<string>) => {
    if ((f.type === "select" || f.type === "radio" || f.type === "multiselect") && !f.options?.length) {
      issues.push({ path: where, message: `"${f.label}" needs at least one option` });
    }
    if (f.options) {
      const vals = new Set<string>();
      for (const o of f.options) {
        if (vals.has(o.value)) issues.push({ path: where, message: `Duplicate option value "${o.value}"` });
        vals.add(o.value);
      }
    }
    if (f.type === "file" && !f.document?.category) {
      issues.push({ path: where, message: `File field "${f.label}" needs a document category` });
    }
    if (f.type === "repeater") {
      if (!f.fields?.length) issues.push({ path: where, message: `Repeater "${f.label}" needs child fields` });
      if (f.minItems !== undefined && f.maxItems !== undefined && f.minItems > f.maxItems) {
        issues.push({ path: where, message: "minItems is greater than maxItems" });
      }
      const childIds = new Set<string>();
      for (const c of f.fields ?? []) {
        if (childIds.has(c.id)) issues.push({ path: `${where}.${c.id}`, message: `Duplicate child id "${c.id}"` });
        childIds.add(c.id);
      }
      for (const c of f.fields ?? []) checkField(c, `${where}.${c.id}`, new Set([...scope, ...childIds]));
      if (f.mapping) {
        const info = profilePathInfo(f.mapping.source);
        if (!info || info.type !== "list") {
          issues.push({ path: where, message: `Repeater mapping "${f.mapping.source}" must point to a profile list` });
        }
      }
    } else if (f.mapping) {
      const isChild = where.split(".").length > 2;
      if (!isChild && !isKnownProfilePath(f.mapping.source)) {
        issues.push({ path: where, message: `Unknown profile path "${f.mapping.source}"` });
      }
    }
    if (f.validation?.pattern) {
      try {
        new RegExp(f.validation.pattern);
      } catch {
        issues.push({ path: where, message: `Invalid regular expression for "${f.label}"` });
      }
      if (/(\([^)]*[+*][^)]*\)[+*{])/.test(f.validation.pattern)) {
        issues.push({ path: where, message: "Pattern contains a nested quantifier (ReDoS risk)" });
      }
    }
    const v = f.validation;
    if (v?.min !== undefined && v?.max !== undefined && v.min > v.max) issues.push({ path: where, message: "min > max" });
    if (v?.minLength !== undefined && v?.maxLength !== undefined && v.minLength > v.maxLength) {
      issues.push({ path: where, message: "minLength > maxLength" });
    }
    for (const [kind, cond] of [
      ["visibleIf", f.visibleIf],
      ["requiredIf", f.requiredIf],
    ] as const) {
      for (const ref of conditionRefs(cond)) {
        if (ref === f.id) issues.push({ path: where, message: `${kind} refers to the field itself` });
        else if (!scope.has(ref)) issues.push({ path: where, message: `${kind} refers to unknown field "${ref}"` });
      }
    }
  };

  const allTop = new Set(topIds.keys());
  for (const s of def.sections) {
    for (const ref of conditionRefs(s.visibleIf)) {
      if (!allTop.has(ref)) issues.push({ path: `sections.${s.id}`, message: `visibleIf refers to unknown field "${ref}"` });
    }
    for (const f of s.fields) checkField(f, `${s.id}.${f.id}`, allTop);
  }

  return issues.length ? { ok: false, issues } : { ok: true, definition: def };
}
