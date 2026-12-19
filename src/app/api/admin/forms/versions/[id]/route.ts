import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteDraft, saveDraft } from "@/lib/forms/studio";
import { parseJson, requireAdmin, route } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = route<Ctx>(async (req, { params }) => {
  const a = await requireAdmin("forms.edit");
  const { id } = await params;
  const body = await parseJson(req, z.object({ definition: z.unknown(), changeNote: z.string().max(500).optional() }));
  const r = await saveDraft(a.user.id, id, body.definition, body.changeNote);
  return NextResponse.json(r, { status: r.ok ? 200 : 422 });
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const a = await requireAdmin("forms.edit");
  const { id } = await params;
  await deleteDraft(a.user.id, id);
  return NextResponse.json({ ok: true });
});
