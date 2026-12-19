import { NextResponse } from "next/server";
import { z } from "zod";
import { createApplication, listApplications } from "@/lib/applications/service";
import { HttpError, parseJson, requireStudent, route } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";

export const GET = route(async () => {
  const s = await requireStudent();
  return NextResponse.json({ applications: await listApplications(s.user.id) });
});

export const POST = route(async (req) => {
  const s = await requireStudent();
  const lim = await rateLimit(`app-create:${s.user.id}`, 30, 3600);
  if (!lim.ok) throw new HttpError(429, "Too many applications created. Try again later.", lim.retryAfter);
  const { programmeId } = await parseJson(req, z.object({ programmeId: z.string().uuid() }));
  const r = await createApplication(s.user.id, programmeId);
  return NextResponse.json({ id: r.application.id, reference: r.application.reference, mapping: r.mapping }, { status: 201 });
});
