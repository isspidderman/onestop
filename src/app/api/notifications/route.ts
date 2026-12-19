import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { requireUser, route } from "@/lib/http";

export const GET = route(async () => {
  const s = await requireUser();
  const rows = await db.select().from(notifications).where(eq(notifications.userId, s.user.id)).orderBy(desc(notifications.createdAt)).limit(50);
  return NextResponse.json({ notifications: rows });
});
