import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { supportMessages, supportTickets } from "@/lib/db/schema";
import { notFound, parseJson, requireAdmin, route } from "@/lib/http";
import { notify } from "@/lib/notifications/service";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const a = await requireAdmin("support.manage");
  const { id } = await params;
  const body = await parseJson(req, z.object({ message: z.string().trim().min(1).max(5000), internal: z.boolean().default(false), status: z.enum(["open", "pending", "resolved"]).optional() }));
  const [t] = await db.select().from(supportTickets).where(eq(supportTickets.id, id));
  if (!t) throw notFound();
  await db.insert(supportMessages).values({ ticketId: id, authorUserId: a.user.id, body: body.message, internal: body.internal });
  await db.update(supportTickets).set({ status: body.status ?? t.status, assignedTo: a.user.id, updatedAt: new Date() }).where(eq(supportTickets.id, id));
  if (!body.internal) await notify({ userId: t.userId, kind: "support", title: "Reply to your support request", body: `OneStop support replied to "${t.subject}".`, link: "/dashboard/support", email: true });
  return NextResponse.json({ ok: true });
});
