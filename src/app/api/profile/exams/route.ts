import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { entranceExams } from "@/lib/db/schema";
import { EXAMS } from "@/lib/form-engine/profile-catalog";
import { parseJson, requireStudent, route } from "@/lib/http";

const schema = z.object({
  exam: z.enum(EXAMS),
  year: z.number().int().min(2015).max(2035).nullable().optional(),
  rollNumber: z.string().trim().max(40).nullable().optional(),
  score: z.number().min(-1000).max(100000).nullable().optional(),
  percentile: z.number().min(0).max(100).nullable().optional(),
  rank: z.number().int().min(1).max(10_000_000).nullable().optional(),
});

export const POST = route(async (req) => {
  const s = await requireStudent();
  const body = await parseJson(req, schema);
  const [row] = await db.insert(entranceExams).values({ userId: s.user.id, ...body }).returning();
  return NextResponse.json({ exam: row });
});
