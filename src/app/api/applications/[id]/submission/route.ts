import { NextResponse } from "next/server";
import { z } from "zod";
import { reportOfficialSubmission } from "@/lib/applications/service";
import { parseJson, requireStudent, route } from "@/lib/http";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const s = await requireStudent();
  const { id } = await params;
  const { officialReference } = await parseJson(req, z.object({ officialReference: z.string().trim().min(3).max(60).regex(/^[A-Za-z0-9/_\- ]+$/, "Use letters, numbers, / - _ only") }));
  await reportOfficialSubmission(s.user.id, id, officialReference);
  return NextResponse.json({ ok: true });
});
