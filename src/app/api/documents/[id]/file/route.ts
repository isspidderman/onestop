import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { documentAccessLogs, documents } from "@/lib/db/schema";
import { clientIp, HttpError, notFound, requireUser, route } from "@/lib/http";
import { storage } from "@/lib/storage";
import { verifyDownload } from "@/lib/storage/signed";

/**
 * Streams a private document. Requires BOTH a valid session for the owner AND
 * a valid, unexpired signature bound to that owner and document.
 */
export const GET = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const s = await requireUser();
  const { id } = await params;
  const url = new URL(req.url);
  if (!verifyDownload(id, s.user.id, url.searchParams.get("exp"), url.searchParams.get("sig"))) throw new HttpError(403, "This link is invalid or has expired");
  const [d] = await db.select().from(documents).where(and(eq(documents.id, id), eq(documents.userId, s.user.id)));
  if (!d || d.status === "deleted") throw notFound("Document not found");
  if (d.scanStatus === "infected") throw new HttpError(403, "This file was blocked by the security scan");
  const bytes = await storage().get(d.storageKey);
  await db.insert(documentAccessLogs).values({ documentId: d.id, actorUserId: s.user.id, action: "view", ip: await clientIp() });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": d.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(d.originalName)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
});
