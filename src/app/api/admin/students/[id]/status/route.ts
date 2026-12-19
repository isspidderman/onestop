import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { destroyAllSessions } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { HttpError, notFound, parseJson, requireAdmin, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const a = await requireAdmin("students.manage");
  const { id } = await params;
  if (id === a.user.id) throw new HttpError(409, "You cannot change your own status");
  const { status, reason } = await parseJson(req, z.object({ status: z.enum(["active", "suspended"]), reason: z.string().trim().min(5).max(500) }));
  const [u] = await db.update(users).set({ status }).where(eq(users.id, id)).returning({ id: users.id });
  if (!u) throw notFound();
  if (status === "suspended") await destroyAllSessions(id);
  await audit({ actorUserId: a.user.id, action: "user.status", entityType: "user", entityId: id, metadata: { status, reason } });
  return NextResponse.json({ ok: true });
});
