import { desc, eq, inArray } from "drizzle-orm";
import { ActionForm } from "@/components/admin/ActionForm";
import { Badge, Card, fmtDateTime, PageHeader, Select, Textarea } from "@/components/ui";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { supportMessages, supportTickets, users } from "@/lib/db/schema";

export const metadata = { title: "Support" };

export default async function SupportAdmin() {
  await adminPage("support.manage");
  const tickets = await db.select({ t: supportTickets, email: users.email }).from(supportTickets).innerJoin(users, eq(users.id, supportTickets.userId)).orderBy(desc(supportTickets.updatedAt)).limit(100);
  const msgs = tickets.length ? await db.select().from(supportMessages).where(inArray(supportMessages.ticketId, tickets.map((t) => t.t.id))).orderBy(supportMessages.createdAt) : [];
  return (
    <>
      <PageHeader title="Support tickets" />
      <div className="space-y-4">
        {tickets.length === 0 && <p className="text-sm text-muted">No tickets.</p>}
        {tickets.map(({ t, email }) => (
          <Card key={t.id} className="p-5">
            <div className="flex justify-between"><div><p className="font-medium">{t.subject}</p><p className="text-sm text-muted">{email} · {fmtDateTime(t.createdAt)}</p></div><Badge tone={t.status === "resolved" ? "green" : "amber"}>{t.status}</Badge></div>
            <ul className="mt-3 space-y-2 text-sm">{msgs.filter((m) => m.ticketId === t.id).map((m) => <li key={m.id} className={`rounded-lg p-2 ${m.internal ? "bg-amber-50" : "bg-slate-50"}`}>{m.internal && <b>Internal: </b>}{m.body}</li>)}</ul>
            <ActionForm action={`/api/admin/support/${t.id}`} submit="Send reply" className="mt-3 space-y-2" transform={(f) => ({ message: f.message, internal: f.internal === "on", status: f.status })}>
              <Textarea name="message" required className="min-h-16" />
              <div className="flex items-center gap-3 text-sm"><label className="flex items-center gap-1"><input type="checkbox" name="internal" /> Internal note</label><Select name="status" defaultValue={t.status} className="w-36"><option value="open">open</option><option value="pending">pending</option><option value="resolved">resolved</option></Select></div>
            </ActionForm>
          </Card>
        ))}
      </div>
    </>
  );
}
