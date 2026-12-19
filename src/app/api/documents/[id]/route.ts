import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { documentAccessLogs, documentPermissions, documents } from "@/lib/db/schema";
import { clientIp, HttpError, notFound, requireStudent, route } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

async function owned(userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound("Document not found");
  const [d] = await db.select().from(documents).where(and(eq(documents.id, id), eq(documents.userId, userId)));
  if (!d || d.status === "deleted") throw notFound("Document not found");
  return d;
}

export const GET = route<Ctx>(async (_req, { params }) => {
  const s = await requireStudent({ verified: false });
  const { id } = await params;
  const d = await owned(s.user.id, id);
  const history = await db.select({ action: documentAccessLogs.action, at: documentAccessLogs.createdAt }).from(documentAccessLogs).where(eq(documentAccessLogs.documentId, d.id)).orderBy(desc(documentAccessLogs.createdAt)).limit(50);
  return NextResponse.json({ document: { id: d.id, category: d.category, name: d.originalName, scanStatus: d.scanStatus, scanDetail: d.scanDetail, createdAt: d.createdAt }, history });
});

/** Soft delete. Blocked while a finalised application references the document. */
export const DELETE = route<Ctx>(async (_req, { params }) => {
  const s = await requireStudent();
  const { id } = await params;
  const d = await owned(s.user.id, id);
  const used = await db.select({ id: documentPermissions.id }).from(documentPermissions).where(and(eq(documentPermissions.documentId, d.id), isNull(documentPermissions.revokedAt)));
  if (used.length) throw new HttpError(409, "This document is part of a finalised application and cannot be deleted. You can upload a replacement for future applications.");
  await db.update(documents).set({ status: "deleted", deletedAt: new Date() }).where(eq(documents.id, d.id));
  await db.insert(documentAccessLogs).values({ documentId: d.id, actorUserId: s.user.id, action: "delete", ip: await clientIp() });
  return NextResponse.json({ ok: true });
});
