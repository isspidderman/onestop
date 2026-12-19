import { NextResponse } from "next/server";
import { z } from "zod";
import { createForm } from "@/lib/forms/studio";
import { parseJson, requireAdmin, route } from "@/lib/http";

export const POST = route(async (req) => {
  const a = await requireAdmin("forms.edit");
  const body = await parseJson(req, z.object({ universityId: z.string().uuid(), name: z.string().trim().min(2).max(200), programmeIds: z.array(z.string().uuid()).max(100).default([]), admissionCycle: z.string().regex(/^20\d{2}$/) }));
  const r = await createForm(a.user.id, body);
  return NextResponse.json({ formId: r.form.id, versionId: r.version.id }, { status: 201 });
});
