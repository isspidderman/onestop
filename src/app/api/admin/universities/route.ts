import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { universities } from "@/lib/db/schema";
import { HttpError, parseJson, requireAdmin, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";
import { cleanUrls, universityInput } from "@/lib/admin/inputs";

export const POST = route(async (req) => {
  const a = await requireAdmin("universities.manage");
  const body = cleanUrls(await parseJson(req, universityInput));
  const [u] = await db.insert(universities).values({ ...body, dataStatus: "unverified", partnershipStatus: "none" }).onConflictDoNothing().returning();
  if (!u) throw new HttpError(409, "A university with this slug exists");
  await audit({ actorUserId: a.user.id, action: "university.create", entityType: "university", entityId: u.id });
  return NextResponse.json({ university: u }, { status: 201 });
});
