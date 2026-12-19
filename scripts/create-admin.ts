// Creates an admin account from the command line (there is no public admin sign-up).
// Usage: npm run admin:create -- --email ops@example.com --role publisher_admin
// The password is read from ADMIN_PASSWORD or generated and printed once.
// MFA is enrolled by the admin at first sign-in (/admin/mfa); admin APIs refuse access until then.
import "./load-env";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { and, eq, sql } from "drizzle-orm";
import { closeDb, db } from "@/lib/db";
import { roles, userRoles, users } from "@/lib/db/schema";
import { ADMIN_ROLES } from "@/lib/auth/rbac";
import { hashPassword, passwordProblems } from "@/lib/auth/password";

const { values } = parseArgs({ options: { email: { type: "string" }, role: { type: "string", default: "support_admin" } } });
const email = values.email?.trim().toLowerCase();
const role = values.role!;
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Pass a valid --email");
  process.exit(1);
}
if (!(ADMIN_ROLES as readonly string[]).includes(role)) {
  console.error(`--role must be one of: ${ADMIN_ROLES.join(", ")}`);
  process.exit(1);
}

const password = process.env.ADMIN_PASSWORD ?? randomBytes(18).toString("base64url");
const problem = passwordProblems(password, email);
if (problem) {
  console.error(`Password rejected: ${problem}`);
  process.exit(1);
}

const [r] = await db.select().from(roles).where(eq(roles.key, role));
if (!r) throw new Error(`Role ${role} not found; run npm run db:seed first`);

let [u] = await db.select().from(users).where(eq(sql`lower(${users.email})`, email));
if (u) {
  console.log(`User ${email} exists; granting role ${role} (password unchanged).`);
} else {
  [u] = await db.insert(users).values({ email, passwordHash: await hashPassword(password), emailVerifiedAt: new Date() }).returning();
  console.log(`Created ${email}. Temporary password (shown once): ${process.env.ADMIN_PASSWORD ? "(from ADMIN_PASSWORD)" : password}`);
}
const existing = await db.select().from(userRoles).where(and(eq(userRoles.userId, u.id), eq(userRoles.roleId, r.id)));
if (!existing.length) await db.insert(userRoles).values({ userId: u.id, roleId: r.id });
console.log(`Role ${role} granted. The admin must enrol an authenticator app at /admin/mfa on first sign-in.`);
await closeDb();
