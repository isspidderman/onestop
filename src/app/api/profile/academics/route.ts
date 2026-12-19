import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { academicRecords } from "@/lib/db/schema";
import { STREAMS } from "@/lib/form-engine/profile-catalog";
import { parseJson, requireStudent, route } from "@/lib/http";

const year = z.number().int().min(1990).max(2035).nullable().optional();
const pct = z.number().min(0).max(100).nullable().optional();
const subject = z.object({ subject: z.string().trim().min(1).max(80), marks_obtained: z.number().min(0).max(1000), max_marks: z.number().positive().max(1000) }).refine((s) => s.marks_obtained <= s.max_marks, "Marks obtained cannot exceed maximum marks");

const record = z.object({
  board: z.string().max(40).nullable().optional(),
  school: z.string().max(150).nullable().optional(),
  rollNumber: z.string().max(40).nullable().optional(),
  passingYear: year,
  percentage: pct,
  cgpa: z.number().min(0).max(10).nullable().optional(),
});

const schema = z.object({
  class10: record.optional(),
  class12: record
    .extend({
      stream: z.enum(STREAMS).nullable().optional(),
      resultStatus: z.enum(["passed", "awaited"]).default("passed"),
      subjects: z.array(subject).max(10).default([]),
    })
    .optional(),
});

export const PUT = route(async (req) => {
  const s = await requireStudent();
  const body = await parseJson(req, schema);
  await db.transaction(async (tx) => {
    for (const level of ["class10", "class12"] as const) {
      const r = body[level];
      if (!r) continue;
      await tx
        .insert(academicRecords)
        .values({ userId: s.user.id, level, ...r, updatedAt: new Date() })
        .onConflictDoUpdate({ target: [academicRecords.userId, academicRecords.level], set: { ...r, updatedAt: new Date() } });
    }
  });
  return NextResponse.json({ ok: true });
});
