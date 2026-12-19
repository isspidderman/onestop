import { NextResponse } from "next/server";
import { newDraftFrom } from "@/lib/forms/studio";
import { requireAdmin, route } from "@/lib/http";

export const POST = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const a = await requireAdmin("forms.edit");
  const { id } = await params;
  const v = await newDraftFrom(a.user.id, id);
  return NextResponse.json({ versionId: v.id, version: v.version }, { status: 201 });
});
