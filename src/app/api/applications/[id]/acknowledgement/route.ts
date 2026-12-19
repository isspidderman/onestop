import { NextResponse } from "next/server";
import { z } from "zod";
import { attachAcknowledgement } from "@/lib/applications/service";
import { parseJson, requireStudent, route } from "@/lib/http";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const s = await requireStudent();
  const { id } = await params;
  const { documentId } = await parseJson(req, z.object({ documentId: z.string().uuid() }));
  await attachAcknowledgement(s.user.id, id, documentId);
  return NextResponse.json({ ok: true });
});
