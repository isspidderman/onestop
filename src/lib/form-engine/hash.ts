import { createHash } from "node:crypto";
import type { FormDefinition } from "./types";

/** Stable content hash of a definition (keys sorted), stored with each version and snapshot. */
export function hashDefinition(def: FormDefinition): string {
  return createHash("sha256").update(stableStringify(def)).digest("hex");
}

function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}
