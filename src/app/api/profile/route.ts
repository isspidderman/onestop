import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { studentProfiles } from "@/lib/db/schema";
import { CATEGORIES, GENDERS } from "@/lib/form-engine/profile-catalog";
import { parseJson, requireStudent, route } from "@/lib/http";
import { buildProfile } from "@/lib/profile/service";

const opt = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => (v === "" ? null : v));

const schema = z.object({
  fullName: z.string().trim().min(2).max(100),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  gender: z.enum(GENDERS).nullable().optional(),
  nationality: opt(60),
  category: z.enum(CATEGORIES).nullable().optional(),
  aadhaarLast4: z.string().regex(/^\d{4}$/).nullable().optional().or(z.literal("").transform(() => null)),
  altPhone: z.string().regex(/^[6-9]\d{9}$/).nullable().optional().or(z.literal("").transform(() => null)),
  addressLine1: opt(200),
  addressLine2: opt(200),
  city: opt(80),
  district: opt(80),
  state: opt(80),
  pincode: z.string().regex(/^[1-9]\d{5}$/).nullable().optional().or(z.literal("").transform(() => null)),
  country: opt(60),
  fatherName: opt(100),
  motherName: opt(100),
  guardianName: opt(100),
  guardianRelation: opt(40),
  guardianPhone: z.string().regex(/^[6-9]\d{9}$/).nullable().optional().or(z.literal("").transform(() => null)),
  guardianEmail: z.string().email().max(254).nullable().optional().or(z.literal("").transform(() => null)),
  guardianOccupation: opt(100),
  annualIncome: z.number().int().min(0).max(1e10).nullable().optional(),
});

export const GET = route(async () => {
  const s = await requireStudent({ verified: false });
  return NextResponse.json({ profile: await buildProfile(s.user.id) });
});

/** Profile edits never touch finalised applications: those read from their own snapshot. */
export const PUT = route(async (req) => {
  const s = await requireStudent();
  const body = await parseJson(req, schema);
  await db
    .insert(studentProfiles)
    .values({ userId: s.user.id, ...body, updatedAt: new Date() })
    .onConflictDoUpdate({ target: studentProfiles.userId, set: { ...body, updatedAt: new Date() } });
  return NextResponse.json({ ok: true });
});
