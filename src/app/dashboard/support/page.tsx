import { desc, eq, inArray } from "drizzle-orm";
import { SupportForm } from "@/components/layout/SupportForm";
import { Badge, Card, CardHeader, fmtDateTime, PageHeader } from "@/components/ui";
import { studentPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { supportMessages, supportTickets } from "@/lib/db/schema";

export const metadata = { title: "Help & support" };

export default async function Support() {
  const s = await studentPage();
  const tickets = await db.select().from(supportTickets).where(eq(supportTickets.userId, s.user.id)).orderBy(desc(supportTickets.createdAt));
  const msgs = tickets.length ? await db.select().from(supportMessages).where(inArray(supportMessages.ticketId, tickets.map((t) => t.id))) : [];
  return (
    <>
      <PageHeader title="Help & support" description="Ask us anything about your applications, documents or payments." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardHeader title="New request" /><div className="p-5"><SupportForm /></div></Card>
        <Card>
          <CardHeader title="Your requests" />
          <ul className="divide-y divide-line">
            {tickets.length === 0 && <li className="px-5 py-4 text-sm text-muted">No requests yet.</li>}
            {tickets.map((t) => (
              <li key={t.id} className="px-5 py-4 text-sm">
                <div className="flex justify-between"><p className="font-medium">{t.subject}</p><Badge tone={t.status === "resolved" ? "green" : "amber"}>{t.status}</Badge></div>
                {msgs.filter((m) => m.ticketId === t.id && !m.internal).map((m) => (
                  <p key={m.id} className={`mt-2 rounded-lg p-2 ${m.authorUserId === s.user.id ? "bg-slate-50" : "bg-brand-50"}`}>{m.body}<span className="block text-xs text-muted">{fmtDateTime(m.createdAt)}</span></p>
                ))}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
