import { NextResponse } from "next/server";
import { z } from "zod";
import { registerStudent } from "@/lib/auth/service";
import { createSession } from "@/lib/auth/session";
import { clientIp, HttpError, parseJson, route } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";

const schema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
  fullName: z.string().trim().min(2).max(100),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  acceptTerms: z.literal(true),
  guardianConsent: z.boolean().optional(),
});

export const POST = route(async (req) => {
  const ip = await clientIp();
  const lim = await rateLimit(`register:${ip ?? "unknown"}`, 10, 3600);
  if (!lim.ok) throw new HttpError(429, "Too many sign-ups from this network. Try again later.", lim.retryAfter);
  const body = await parseJson(req, schema);
  const user = await registerStudent({ ...body, ip });
  if (user) await createSession(user.id, { ip, userAgent: req.headers.get("user-agent") });
  // Same response whether or not the email already existed (no account enumeration).
  return NextResponse.json({ ok: true, message: "Check your email to verify your account." });
});
