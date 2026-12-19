import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { entranceExams } from "@/lib/db/schema";
import { notFound, requireStudent, route } from "@/lib/http";

export const DELETE = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const s = await requireStudent();
  const { id } = await params;
  const del = await db.delete(entranceExams).where(and(eq(entranceExams.id, id), eq(entranceExams.userId, s.user.id))).returning({ id: entranceExams.id });
  if (!del.length) throw notFound();
  return NextResponse.json({ ok: true });
});
