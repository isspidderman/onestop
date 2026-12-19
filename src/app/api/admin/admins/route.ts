import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ADMIN_ROLES } from "@/lib/auth/rbac";
import { destroyAllSessions } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { roles, userRoles, users } from "@/lib/db/schema";
import { HttpError, notFound, parseJson, requireAdmin, route } from "@/lib/http";
import { audit } from "@/lib/security/audit";

const schema = z.object({ email: z.string().email(), role: z.enum(ADMIN_ROLES as [string, ...string[]]), action: z.enum(["grant", "revoke"]) });

/** Grant/revoke admin roles. Super admin only; you cannot change your own roles. */
export const POST = route(async (req) => {
  const a = await requireAdmin("admins.manage");
  const body = await parseJson(req, schema);
  const [target] = await db.select().from(users).where(sql`lower(${users.email}) = ${body.email.toLowerCase()}`);
  if (!target) throw notFound("No user with that email");
  if (target.id === a.user.id) throw new HttpError(409, "You cannot change your own roles");
  const [role] = await db.select().from(roles).where(eq(roles.key, body.role));
  if (body.action === "grant") {
    await db.insert(userRoles).values({ userId: target.id, roleId: role.id, grantedBy: a.user.id }).onConflictDoNothing();
  } else {
    await db.delete(userRoles).where(and(eq(userRoles.userId, target.id), eq(userRoles.roleId, role.id)));
  }
  await destroyAllSessions(target.id); // force re-login so new privileges require MFA
  await audit({ actorUserId: a.user.id, action: `admin.${body.action}`, entityType: "user", entityId: target.id, metadata: { role: body.role } });
  return NextResponse.json({ ok: true });
});
