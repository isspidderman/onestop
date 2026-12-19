import { NextResponse } from "next/server";
import { finalizeApplication } from "@/lib/applications/service";
import { requireStudent, route } from "@/lib/http";

export const POST = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const s = await requireStudent();
  const { id } = await params;
  const result = await finalizeApplication(s.user.id, id);
  return NextResponse.json({ ok: true, result: result ?? null });
});
