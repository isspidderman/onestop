import type { Transform } from "./types";

export class TransformError extends Error {}

/**
 * Apply mapping transforms in order. Any transform that cannot be applied
 * safely throws TransformError: the mapping engine then marks the field
 * "uncertain" and asks the student, instead of guessing.
 */
export function applyTransforms(value: unknown, transforms: Transform[] = []): unknown {
  return transforms.reduce((v, t) => applyOne(v, t), value);
}

function applyOne(v: unknown, t: Transform): unknown {
  if (v === undefined || v === null) return v;
  switch (t.kind) {
    case "uppercase":
      return String(v).toUpperCase();
    case "lowercase":
      return String(v).toLowerCase();
    case "trim":
      return String(v).trim();
    case "to_string":
      return String(v);
    case "to_number": {
      const n = typeof v === "number" ? v : Number(String(v).trim());
      if (String(v).trim() === "" || !Number.isFinite(n)) throw new TransformError(`"${v}" is not a number`);
      return n;
    }
    case "round": {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new TransformError(`"${v}" is not a number`);
      const f = 10 ** t.decimals;
      return Math.round(n * f) / f;
    }
    case "date_format":
    case "year_from_date": {
      const iso = String(v);
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
      if (!m) throw new TransformError(`"${v}" is not an ISO date`);
      if (t.kind === "year_from_date") return Number(m[1]);
      if (t.format === "DD/MM/YYYY") return `${m[3]}/${m[2]}/${m[1]}`;
      if (t.format === "MM/DD/YYYY") return `${m[2]}/${m[3]}/${m[1]}`;
      return `${m[1]}-${m[2]}-${m[3]}`;
    }
    case "map_values": {
      const key = String(v);
      if (Object.prototype.hasOwnProperty.call(t.map, key)) return t.map[key];
      if (t.strict !== false) throw new TransformError(`No mapping for value "${key}"`);
      return v;
    }
    case "cgpa_to_percentage": {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 10) throw new TransformError(`"${v}" is not a valid CGPA`);
      return Math.round(n * t.factor * 100) / 100;
    }
    case "first_word":
      return String(v).trim().split(/\s+/)[0] ?? "";
    case "last_words": {
      const parts = String(v).trim().split(/\s+/);
      if (parts.length < 2) throw new TransformError("Name has a single word; cannot split surname safely");
      return parts.slice(1).join(" ");
    }
    default:
      throw new TransformError("Unknown transform");
  }
}
