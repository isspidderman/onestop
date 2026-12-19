import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/Logo";
import { MfaForm } from "@/components/admin/MfaForm";
import { getSession } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/auth/rbac";

export const metadata = { title: "Admin verification" };

export default async function Mfa() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.user.roles.some((r) => isAdminRole(r.key))) redirect("/dashboard");
  if (s.mfaVerified && s.user.mfaEnabled) redirect("/admin");
  return (
    <div className="grid min-h-screen place-items-center bg-paper px-4">
      <div className="w-full max-w-sm">
        <Logo />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">{s.user.mfaEnabled ? "Two-step verification" : "Set up two-step verification"}</h1>
        <p className="mt-1 text-sm text-muted">Admin access requires an authenticator app code.</p>
        <div className="mt-6"><MfaForm enrolled={s.user.mfaEnabled} /></div>
      </div>
    </div>
  );
}
