/**
 * OneStop dynamic form engine: type definitions.
 *
 * A university application form is pure data (a FormDefinition). The same
 * renderer, validator, mapping engine and progress calculator work for every
 * university, whatever its number of sections or fields.
 */

export type Primitive = string | number | boolean | null;
export type RowValue = Record<string, AnswerValue>;
export type AnswerValue = Primitive | string[] | RowValue[] | undefined;
export type Answers = Record<string, AnswerValue>;

/* ----------------------------- Conditions ----------------------------- */

export type ConditionOp =
  | "eq"
  | "neq"
  | "in"
  | "notIn"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "truthy"
  | "falsy"
  | "contains";

export interface FieldCondition {
  field: string;
  op: ConditionOp;
  value?: Primitive | Primitive[];
}
export interface AllCondition {
  all: Condition[];
}
export interface AnyCondition {
  any: Condition[];
}
export interface NotCondition {
  not: Condition;
}
export type Condition = FieldCondition | AllCondition | AnyCondition | NotCondition;

/* ---------------------------- Transforms ------------------------------ */

export type Transform =
  | { kind: "uppercase" }
  | { kind: "lowercase" }
  | { kind: "trim" }
  | { kind: "to_number" }
  | { kind: "to_string" }
  | { kind: "round"; decimals: number }
  | { kind: "date_format"; format: "DD/MM/YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY" }
  | { kind: "year_from_date" }
  | { kind: "map_values"; map: Record<string, string>; strict?: boolean }
  | { kind: "cgpa_to_percentage"; factor: number }
  | { kind: "first_word" }
  | { kind: "last_words" };

export interface ProfileMapping {
  /** Path into the student profile, e.g. "personal.full_name" or "exams[exam=JEE_MAIN].percentile". */
  source: string;
  transforms?: Transform[];
}

/* ------------------------------ Fields -------------------------------- */

export type FieldType =
  | "text"
  | "textarea"
  | "email"
  | "phone"
  | "number"
  | "date"
  | "select"
  | "radio"
  | "checkbox"
  | "multiselect"
  | "file"
  | "info"
  | "declaration"
  | "consent"
  | "repeater";

export const INPUT_FIELD_TYPES: FieldType[] = [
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
  "declaration",
  "consent",
  "repeater",
];

export interface FieldOption {
  value: string;
  label: string;
}

export interface ValidationRules {
  min?: number;
  max?: number;
  integer?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  patternMessage?: string;
  /** ISO date or "today" or "today-<n>y" (n years ago) */
  minDate?: string;
  maxDate?: string;
  minSelected?: number;
  maxSelected?: number;
}

export interface DocumentRequirement {
  category: string;
  accept?: string[];
  maxSizeMb?: number;
}

export interface FieldDefinition {
  id: string;
  type: FieldType;
  label: string;
  description?: string;
  placeholder?: string;
  required?: boolean;
  /** Required only when this condition holds (in addition to visibility). */
  requiredIf?: Condition;
  defaultValue?: Primitive | string[];
  validation?: ValidationRules;
  visibleIf?: Condition;
  options?: FieldOption[];
  mapping?: ProfileMapping;
  document?: DocumentRequirement;
  /** Body text for info/declaration/consent blocks. */
  content?: string;
  /** Repeater only. */
  fields?: FieldDefinition[];
  minItems?: number;
  maxItems?: number;
  itemLabel?: string;
}

export interface SectionDefinition {
  id: string;
  title: string;
  description?: string;
  visibleIf?: Condition;
  fields: FieldDefinition[];
}

export interface FormDefinition {
  schemaVersion: 1;
  title: string;
  description?: string;
  sections: SectionDefinition[];
}

/* ----------------------------- Mapping -------------------------------- */

export type ProvenanceStatus =
  | "auto" // filled from profile, value valid
  | "missing" // no value in profile -> manual entry required
  | "uncertain" // profile value exists but could not be safely mapped
  | "conflict" // student's answer differs from current profile value
  | "manual" // entered by the student
  | "edited"; // auto-filled, then changed by the student

export interface FieldProvenance {
  status: ProvenanceStatus;
  source?: string;
  /** Value found in the profile (after transforms) at last sync. */
  profileValue?: AnswerValue;
  reason?: string;
  syncedAt?: string;
}

export type Provenance = Record<string, FieldProvenance>;

export interface DocumentRef {
  id: string;
  category: string;
  name: string;
  scanStatus: "clean" | "pending" | "infected" | "error" | "skipped";
  createdAt: string;
}

export interface MappingContext {
  profile: Record<string, unknown>;
  documents: DocumentRef[];
}

/* ----------------------------- Validation ----------------------------- */

export interface FieldError {
  fieldId: string;
  /** For repeater children: index of the row. */
  row?: number;
  childId?: string;
  message: string;
}

export interface SectionProgress {
  id: string;
  title: string;
  visible: boolean;
  requiredTotal: number;
  requiredDone: number;
  errorCount: number;
  complete: boolean;
}

export interface FormProgress {
  percent: number;
  requiredTotal: number;
  requiredDone: number;
  sections: SectionProgress[];
  errors: FieldError[];
  missingDocuments: { fieldId: string; label: string; category: string }[];
}
