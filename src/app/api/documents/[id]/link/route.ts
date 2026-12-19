import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { documents } from "@/lib/db/schema";
import { notFound, requireStudent, route } from "@/lib/http";
import { signDownload } from "@/lib/storage/signed";

/** Issue a 5-minute signed link for the owner. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const s = await requireStudent({ verified: false });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound();
  const [d] = await db.select({ id: documents.id, status: documents.status }).from(documents).where(and(eq(documents.id, id), eq(documents.userId, s.user.id)));
  if (!d || d.status === "deleted") throw notFound("Document not found");
  return NextResponse.json({ url: signDownload(d.id, s.user.id) });
});
