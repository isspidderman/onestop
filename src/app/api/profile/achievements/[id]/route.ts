import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { achievements } from "@/lib/db/schema";
import { notFound, requireStudent, route } from "@/lib/http";

export const DELETE = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const s = await requireStudent();
  const { id } = await params;
  const del = await db.delete(achievements).where(and(eq(achievements.id, id), eq(achievements.userId, s.user.id))).returning({ id: achievements.id });
  if (!del.length) throw notFound();
  return NextResponse.json({ ok: true });
});
