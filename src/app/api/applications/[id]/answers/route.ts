import { NextResponse } from "next/server";
import { z } from "zod";
import { saveAnswers } from "@/lib/applications/service";
import { HttpError, parseJson, requireStudent, route } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";

const schema = z.object({ answers: z.record(z.string().max(64), z.any()), revision: z.number().int().min(0) });

export const PUT = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const s = await requireStudent();
  const lim = await rateLimit(`autosave:${s.user.id}`, 240, 600);
  if (!lim.ok) throw new HttpError(429, "Saving too often. Slow down.", lim.retryAfter);
  const { id } = await params;
  const body = await parseJson(req, schema);
  return NextResponse.json(await saveAnswers(s.user.id, id, body as never));
});
