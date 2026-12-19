import { AppShell } from "@/components/layout/AppShell";
import { adminPage } from "@/lib/auth/guards";
import type { Permission } from "@/lib/auth/rbac";

const NAV: { href: string; label: string; perm?: Permission; exact?: boolean }[] = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/forms", label: "Form studio", perm: "forms.edit" },
  { href: "/admin/universities", label: "Universities", perm: "universities.manage" },
  { href: "/admin/applications", label: "Applications", perm: "applications.read" },
  { href: "/admin/payments", label: "Payments & refunds", perm: "payments.read" },
  { href: "/admin/students", label: "Students", perm: "students.read" },
  { href: "/admin/support", label: "Support", perm: "support.manage" },
  { href: "/admin/audit", label: "Security logs", perm: "audit.read" },
  { href: "/admin/admins", label: "Admin roles", perm: "admins.manage" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await adminPage();
  return (
    <AppShell homeHref="/admin" badge="Admin" user={s.user.email} nav={NAV.filter((n) => !n.perm || s.permissions.has(n.perm))}>
      {children}
    </AppShell>
  );
}
