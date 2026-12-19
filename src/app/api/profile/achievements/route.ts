import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { achievements } from "@/lib/db/schema";
import { parseJson, requireStudent, route } from "@/lib/http";

const schema = z.object({
  kind: z.enum(["extracurricular", "sports", "award", "certificate"]),
  title: z.string().trim().min(2).max(150),
  level: z.enum(["school", "district", "state", "national", "international"]).nullable().optional(),
  year: z.number().int().min(2005).max(2035).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
});

export const POST = route(async (req) => {
  const s = await requireStudent();
  const body = await parseJson(req, schema);
  const [row] = await db.insert(achievements).values({ userId: s.user.id, ...body }).returning();
  return NextResponse.json({ achievement: row });
});
