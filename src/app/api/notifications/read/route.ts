import { and, eq, inArray, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { parseJson, requireUser, route } from "@/lib/http";

export const POST = route(async (req) => {
  const s = await requireUser();
  const { ids } = await parseJson(req, z.object({ ids: z.array(z.string().uuid()).max(100).optional() }));
  const where = ids?.length
    ? and(eq(notifications.userId, s.user.id), inArray(notifications.id, ids), isNull(notifications.readAt))
    : and(eq(notifications.userId, s.user.id), isNull(notifications.readAt));
  await db.update(notifications).set({ readAt: new Date() }).where(where);
  return NextResponse.json({ ok: true });
});
