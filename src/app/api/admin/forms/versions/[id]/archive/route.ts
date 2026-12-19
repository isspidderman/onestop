import { NextResponse } from "next/server";
import { archiveVersion } from "@/lib/forms/studio";
import { requireAdmin, route } from "@/lib/http";

export const POST = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const a = await requireAdmin("forms.publish");
  const { id } = await params;
  await archiveVersion(a.user.id, id);
  return NextResponse.json({ ok: true });
});
