import { and, count, eq, isNull } from "drizzle-orm";
import { AppShell } from "@/components/layout/AppShell";
import { studentPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const s = await studentPage();
  const [{ n }] = await db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, s.user.id), isNull(notifications.readAt)));
  return (
    <AppShell
      homeHref="/dashboard"
      user={s.user.email}
      nav={[
        { href: "/dashboard", label: "Overview", exact: true },
        { href: "/dashboard/applications", label: "Applications" },
        { href: "/dashboard/profile", label: "My profile" },
        { href: "/dashboard/documents", label: "Document vault" },
        { href: "/universities", label: "Find universities" },
        { href: "/dashboard/payments", label: "Payments" },
        { href: "/dashboard/notifications", label: "Notifications", count: n },
        { href: "/dashboard/support", label: "Help & support" },
      ]}
    >
      {children}
    </AppShell>
  );
}
