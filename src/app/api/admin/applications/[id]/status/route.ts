import { NextResponse } from "next/server";
import { z } from "zod";
import { adminSetStatus } from "@/lib/applications/service";
import { parseJson, requireAdmin, route } from "@/lib/http";

/** Record a status the UNIVERSITY confirmed. The note must say how it was confirmed. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const a = await requireAdmin("applications.update_status");
  const { id } = await params;
  const body = await parseJson(
    req,
    z.object({
      to: z.enum(["university_verified", "under_review", "shortlisted", "interview_scheduled", "accepted", "rejected", "waitlisted"]),
      note: z.string().trim().min(10, "Describe how the university confirmed this").max(1000),
    }),
  );
  await adminSetStatus(a.user.id, id, body.to, body.note);
  return NextResponse.json({ ok: true });
});
