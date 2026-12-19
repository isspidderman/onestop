import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnedApplication } from "@/lib/applications/service";
import { db } from "@/lib/db";
import { supportMessages, supportTickets } from "@/lib/db/schema";
import { HttpError, parseJson, requireUser, route } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";

export const POST = route(async (req) => {
  const s = await requireUser();
  const lim = await rateLimit(`support:${s.user.id}`, 10, 3600);
  if (!lim.ok) throw new HttpError(429, "Too many tickets. Try again later.", lim.retryAfter);
  const body = await parseJson(req, z.object({ subject: z.string().trim().min(3).max(150), message: z.string().trim().min(5).max(5000), applicationId: z.string().uuid().optional() }));
  if (body.applicationId) await getOwnedApplication(s.user.id, body.applicationId);
  const ticket = await db.transaction(async (tx) => {
    const [t] = await tx.insert(supportTickets).values({ userId: s.user.id, subject: body.subject, applicationId: body.applicationId }).returning();
    await tx.insert(supportMessages).values({ ticketId: t.id, authorUserId: s.user.id, body: body.message });
    return t;
  });
  return NextResponse.json({ id: ticket.id }, { status: 201 });
});
