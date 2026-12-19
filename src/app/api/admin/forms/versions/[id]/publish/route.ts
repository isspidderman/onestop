import { NextResponse } from "next/server";
import { z } from "zod";
import { publishVersion } from "@/lib/forms/studio";
import { parseJson, requireAdmin, route } from "@/lib/http";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const a = await requireAdmin("forms.publish");
  const { id } = await params;
  const body = await parseJson(req, z.object({ changeNote: z.string().trim().min(3).max(500), admissionCycle: z.string().regex(/^20\d{2}$/).optional() }));
  const v = await publishVersion(a.user.id, id, body);
  return NextResponse.json({ version: { id: v.id, version: v.version, status: v.status } });
});
