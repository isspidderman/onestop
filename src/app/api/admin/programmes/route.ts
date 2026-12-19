import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { programmes } from "@/lib/db/schema";
import { parseJson, requireAdmin, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";
import { programmeInput } from "@/lib/admin/inputs";

export const POST = route(async (req) => {
  const a = await requireAdmin("universities.manage");
  const body = await parseJson(req, programmeInput);
  const [p] = await db.insert(programmes).values({ ...body, dataStatus: "unverified" }).returning();
  await audit({ actorUserId: a.user.id, action: "programme.create", entityType: "programme", entityId: p.id });
  return NextResponse.json({ programme: p }, { status: 201 });
});
