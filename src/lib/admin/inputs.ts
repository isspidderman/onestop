import { z } from "zod";
import { HttpError } from "../http";
import { safeExternalUrl } from "../security/url";

export const universityInput = z.object({
  name: z.string().trim().min(3).max(200),
  slug: z.string().regex(/^[a-z0-9-]{3,100}$/),
  city: z.string().trim().max(80).nullable().optional(),
  state: z.string().trim().max(80).nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  applicationPortalUrl: z.string().max(300).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  officialProcess: z.string().max(5000).nullable().optional(),
  sourceUrl: z.string().max(300).nullable().optional(),
  published: z.boolean().optional(),
});

/** Every admin-entered link must be a safe public https URL (no javascript:, internal hosts, etc). */
export function cleanUrls<T extends { website?: string | null; applicationPortalUrl?: string | null; sourceUrl?: string | null }>(b: T): T {
  for (const k of ["website", "applicationPortalUrl", "sourceUrl"] as const) {
    if (b[k]) {
      const safe = safeExternalUrl(b[k]);
      if (!safe) throw new HttpError(422, `${k} must be a public https:// URL`);
      b[k] = safe;
    }
  }
  return b;
}


export const programmeInput = z.object({
  universityId: z.string().uuid(),
  name: z.string().trim().min(2).max(200),
  degree: z.string().trim().min(1).max(40),
  level: z.enum(["ug", "pg"]),
  specialization: z.string().max(100).nullable().optional(),
  durationYears: z.number().int().min(1).max(7).nullable().optional(),
  eligibilitySummary: z.string().max(2000).nullable().optional(),
  admissionCycle: z.string().regex(/^20\d{2}$/),
  universityFeeInr: z.number().int().min(0).max(1_000_000).nullable().optional(),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  active: z.boolean().optional(),
});

