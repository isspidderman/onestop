import { NextResponse } from "next/server";
import { z } from "zod";
import { requestPasswordReset } from "@/lib/auth/service";
import { clientIp, parseJson, route } from "@/lib/http";

export const POST = route(async (req) => {
  const { email } = await parseJson(req, z.object({ email: z.string().max(254) }));
  await requestPasswordReset(email, await clientIp());
  return NextResponse.json({ ok: true, message: "If an account exists for that email, a reset link has been sent." });
});
