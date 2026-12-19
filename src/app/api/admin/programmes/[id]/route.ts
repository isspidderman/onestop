import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { programmes } from "@/lib/db/schema";
import { forbidden, notFound, parseJson, requireAdmin, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";
import { programmeInput } from "@/lib/admin/inputs";

export const PUT = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const a = await requireAdmin("universities.manage");
  const { id } = await params;
  const body = await parseJson(req, programmeInput.omit({ universityId: true }).partial().extend({ dataStatus: z.enum(["verified", "unverified"]).optional() }));
  if (body.dataStatus && !a.permissions.has("universities.verify")) throw forbidden();
  const [p] = await db
    .update(programmes)
    .set({ ...body, verifiedAt: body.dataStatus === "verified" ? new Date() : body.dataStatus === "unverified" ? null : undefined })
    .where(eq(programmes.id, id))
    .returning();
  if (!p) throw notFound();
  await audit({ actorUserId: a.user.id, action: "programme.update", entityType: "programme", entityId: id, metadata: { fields: Object.keys(body) } });
  return NextResponse.json({ programme: p });
});
