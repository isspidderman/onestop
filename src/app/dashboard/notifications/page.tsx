import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { MarkAllRead } from "@/components/layout/MarkAllRead";
import { Card, EmptyState, fmtDateTime, PageHeader } from "@/components/ui";
import { studentPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";

export const metadata = { title: "Notifications" };

export default async function Notifications() {
  const s = await studentPage();
  const rows = await db.select().from(notifications).where(eq(notifications.userId, s.user.id)).orderBy(desc(notifications.createdAt)).limit(100);
  return (
    <>
      <PageHeader title="Notifications" description="Deadline reminders, missing documents, payments and application updates." action={rows.some((r) => !r.readAt) ? <MarkAllRead /> : undefined} />
      {rows.length === 0 ? <EmptyState title="You're all caught up" /> : (
        <Card>
          <ul className="divide-y divide-line">
            {rows.map((n) => (
              <li key={n.id} className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-brand-500"}`} />
                  <div>
                    <p className="text-sm font-medium">{n.link ? <Link href={n.link} className="hover:text-brand-700">{n.title}</Link> : n.title}</p>
                    <p className="text-sm text-muted">{n.body}</p>
                    <p className="mt-0.5 text-xs text-muted">{fmtDateTime(n.createdAt)}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
