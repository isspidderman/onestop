import { NextResponse } from "next/server";
import { loadWorkspace } from "@/lib/applications/service";
import { requireStudent, route } from "@/lib/http";

export const GET = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const s = await requireStudent();
  const { id } = await params;
  return NextResponse.json(await loadWorkspace(s.user.id, id));
});
