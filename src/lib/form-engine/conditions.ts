import type { Answers, AnswerValue, Condition, FieldCondition, Primitive, RowValue } from "./types";

/**
 * Safe, declarative condition evaluator. No eval / Function(): conditions are
 * plain JSON evaluated against the answers. Inside a repeater row, a field id
 * is first looked up in the row, then in the top-level answers.
 */
export function evaluateCondition(cond: Condition | undefined, answers: Answers, row?: RowValue): boolean {
  if (!cond) return true;
  if ("all" in cond) return cond.all.every((c) => evaluateCondition(c, answers, row));
  if ("any" in cond) return cond.any.some((c) => evaluateCondition(c, answers, row));
  if ("not" in cond) return !evaluateCondition(cond.not, answers, row);
  return evaluateFieldCondition(cond, answers, row);
}

function lookup(field: string, answers: Answers, row?: RowValue): AnswerValue {
  if (row && Object.prototype.hasOwnProperty.call(row, field)) return row[field];
  return Object.prototype.hasOwnProperty.call(answers, field) ? answers[field] : undefined;
}

export function isEmpty(v: AnswerValue): boolean {
  return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
}

function toComparable(v: AnswerValue): Primitive {
  if (Array.isArray(v)) return null;
  if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  return v ?? null;
}

function evaluateFieldCondition(c: FieldCondition, answers: Answers, row?: RowValue): boolean {
  const actual = lookup(c.field, answers, row);
  switch (c.op) {
    case "truthy":
      return !isEmpty(actual) && actual !== false;
    case "falsy":
      return isEmpty(actual) || actual === false;
    case "eq":
      return looseEq(actual, c.value as Primitive);
    case "neq":
      return !looseEq(actual, c.value as Primitive);
    case "in":
      return Array.isArray(c.value) && c.value.some((v) => looseEq(actual, v));
    case "notIn":
      return !(Array.isArray(c.value) && c.value.some((v) => looseEq(actual, v)));
    case "contains":
      return Array.isArray(actual) && (actual as unknown[]).includes(c.value as never);
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const a = toComparable(actual);
      const b = toComparable(c.value as Primitive);
      if (typeof a !== "number" || typeof b !== "number") return false;
      if (c.op === "gt") return a > b;
      if (c.op === "gte") return a >= b;
      if (c.op === "lt") return a < b;
      return a <= b;
    }
    default:
      return false;
  }
}

function looseEq(a: AnswerValue, b: Primitive): boolean {
  if (Array.isArray(a)) return false;
  if (a === b) return true;
  if (a === undefined || a === null || b === null) return (a ?? null) === b;
  return String(a) === String(b);
}

/** Collect every field id referenced by a condition. */
export function conditionRefs(cond: Condition | undefined, out: Set<string> = new Set()): Set<string> {
  if (!cond) return out;
  if ("all" in cond) cond.all.forEach((c) => conditionRefs(c, out));
  else if ("any" in cond) cond.any.forEach((c) => conditionRefs(c, out));
  else if ("not" in cond) conditionRefs(cond.not, out);
  else out.add(cond.field);
  return out;
}
