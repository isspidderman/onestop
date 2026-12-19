import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { universities } from "@/lib/db/schema";
import { forbidden, notFound, parseJson, requireAdmin, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";
import { cleanUrls, universityInput } from "@/lib/admin/inputs";

const schema = universityInput.partial().extend({
  dataStatus: z.enum(["verified", "unverified"]).optional(),
  // Partnership can only be recorded with a reference to the signed agreement.
  partnership: z.object({ status: z.enum(["none", "partner"]), agreementReference: z.string().min(3).max(200) }).optional(),
});

export const PUT = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const a = await requireAdmin("universities.manage");
  const { id } = await params;
  const body = cleanUrls(await parseJson(req, schema));
  const { dataStatus, partnership, ...rest } = body;
  const patch: Partial<typeof universities.$inferInsert> = { ...rest, updatedAt: new Date() };
  if (dataStatus) {
    if (!a.permissions.has("universities.verify")) throw forbidden();
    patch.dataStatus = dataStatus;
    patch.verifiedAt = dataStatus === "verified" ? new Date() : null;
    patch.verifiedBy = dataStatus === "verified" ? a.user.id : null;
  }
  if (partnership) {
    if (!a.permissions.has("integrations.manage")) throw forbidden();
    patch.partnershipStatus = partnership.status;
  }
  const [u] = await db.update(universities).set(patch).where(eq(universities.id, id)).returning();
  if (!u) throw notFound();
  await audit({ actorUserId: a.user.id, action: "university.update", entityType: "university", entityId: id, metadata: { fields: Object.keys(body), partnership } });
  return NextResponse.json({ university: u });
});
