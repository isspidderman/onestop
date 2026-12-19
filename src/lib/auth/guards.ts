import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "./session";
import { isAdminRole, permissionsFor, type Permission } from "./rbac";

/** Page guards: redirect instead of returning JSON errors. */
export async function studentPage(opts: { allowUnverified?: boolean } = {}) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.user.roles.some((r) => r.key === "student")) redirect(s.user.roles.some((r) => isAdminRole(r.key)) ? "/admin" : "/");
  if (!opts.allowUnverified && !s.user.emailVerified) redirect("/verify-email");
  return s;
}

export async function adminPage(permission?: Permission) {
  const s = await getSession();
  if (!s) redirect("/login");
  const keys = s.user.roles.map((r) => r.key);
  if (!keys.some(isAdminRole)) redirect("/dashboard");
  if (!s.user.mfaEnabled) redirect("/admin/mfa?setup=1");
  if (!s.mfaVerified) redirect("/admin/mfa");
  const permissions = permissionsFor(keys);
  if (permission && !permissions.has(permission)) redirect("/admin?denied=1");
  return { ...s, permissions };
}
