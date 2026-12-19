import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { documentAccessLogs, documents } from "@/lib/db/schema";
import { clientIp, HttpError, requireStudent, route } from "@/lib/http";
import { sha256 } from "@/lib/security/crypto";
import { rateLimit } from "@/lib/security/rate-limit";
import { CATEGORY_KEYS, MAX_FILE_BYTES } from "@/lib/storage/files";
import { storage } from "@/lib/storage";
import { scanBuffer, sniffMime } from "@/lib/storage/scan";

export const GET = route(async () => {
  const s = await requireStudent({ verified: false });
  const rows = await db
    .select({ id: documents.id, category: documents.category, name: documents.originalName, mimeType: documents.mimeType, sizeBytes: documents.sizeBytes, scanStatus: documents.scanStatus, createdAt: documents.createdAt })
    .from(documents)
    .where(and(eq(documents.userId, s.user.id), eq(documents.status, "active")))
    .orderBy(desc(documents.createdAt));
  return NextResponse.json({ documents: rows });
});

/** Upload (or replace) a document. Type is sniffed from bytes; filename is never used as a path. */
export const POST = route(async (req) => {
  const s = await requireStudent();
  const lim = await rateLimit(`upload:${s.user.id}`, 30, 3600);
  if (!lim.ok) throw new HttpError(429, "Upload limit reached. Try again later.", lim.retryAfter);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES + 100_000) throw new HttpError(413, "Files must be 5 MB or smaller");
  const form = await req.formData();
  const file = form.get("file");
  const category = String(form.get("category") ?? "");
  const replaceId = form.get("replaceId") ? String(form.get("replaceId")) : null;
  if (!(file instanceof File)) throw new HttpError(400, "No file uploaded");
  if (!CATEGORY_KEYS.has(category)) throw new HttpError(400, "Unknown document category");
  if (file.size === 0 || file.size > MAX_FILE_BYTES) throw new HttpError(413, "Files must be between 1 byte and 5 MB");

  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buf);
  if (!mime) throw new HttpError(415, "Only PDF, JPEG and PNG files are accepted");
  if (["photograph", "signature"].includes(category) && mime === "application/pdf") throw new HttpError(415, "Photographs and signatures must be JPEG or PNG");

  const scan = await scanBuffer(buf, mime);
  if (scan.status === "infected") {
    await db.insert(documentAccessLogs).values({ documentId: (await quarantineRecord(s.user.id, category, file.name, mime, buf, scan.detail)).id, actorUserId: s.user.id, action: "upload_blocked", ip: await clientIp() });
    throw new HttpError(422, "This file was blocked by our security scan");
  }

  const key = `documents/${s.user.id}/${randomUUID()}`;
  await storage().put(key, buf, mime);
  const name = file.name.replace(/[^\w.\- ()]/g, "_").slice(0, 120) || "document";
  const doc = await db.transaction(async (tx) => {
    let replaced: string | null = null;
    if (replaceId) {
      const [old] = await tx.select().from(documents).where(and(eq(documents.id, replaceId), eq(documents.userId, s.user.id), eq(documents.status, "active")));
      if (!old) throw new HttpError(404, "Document to replace not found");
      replaced = old.id;
    }
    const [d] = await tx
      .insert(documents)
      .values({ userId: s.user.id, category, originalName: name, mimeType: mime, sizeBytes: buf.length, sha256: sha256(buf), storageKey: key, scanStatus: scan.status, scanDetail: scan.detail })
      .returning();
    if (replaced) {
      // Old file is kept (not deleted) because finalised applications may reference it.
      await tx.update(documents).set({ status: "replaced", replacedById: d.id }).where(eq(documents.id, replaced));
      await tx.insert(documentAccessLogs).values({ documentId: replaced, actorUserId: s.user.id, action: "replace", ip: await clientIp() });
    }
    await tx.insert(documentAccessLogs).values({ documentId: d.id, actorUserId: s.user.id, action: "upload", ip: await clientIp() });
    return d;
  });
  return NextResponse.json({ document: { id: doc.id, category: doc.category, name: doc.originalName, scanStatus: doc.scanStatus } });
});

async function quarantineRecord(userId: string, category: string, name: string, mime: string, buf: Buffer, detail?: string) {
  // Keep a metadata-only record of blocked uploads for the security log; bytes are discarded.
  const [d] = await db
    .insert(documents)
    .values({ userId, category, originalName: name.slice(0, 120), mimeType: mime, sizeBytes: buf.length, sha256: sha256(buf), storageKey: `quarantine/${randomUUID()}`, scanStatus: "infected", scanDetail: detail, status: "deleted", deletedAt: new Date() })
    .returning();
  return d;
}
