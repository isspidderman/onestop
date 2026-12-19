import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/ActionForm";
import { StatusBadge } from "@/components/applications/StatusBadge";
import { Card, CardHeader, Field, fmtDateTime, PageHeader, Select, Textarea } from "@/components/ui";
import { EVIDENCE_LABEL, STATUS_LABEL, type AppStatus, type Evidence } from "@/lib/applications/status";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { applicationEvents, applications, applicationSnapshots, programmes, submissionRecords, universities, users } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";

export default async function AppAdmin({ params }: { params: Promise<{ id: string }> }) {
  const s = await adminPage("applications.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [row] = await db.select({ a: applications, uni: universities.name, prog: programmes.name, email: users.email }).from(applications).innerJoin(universities, eq(universities.id, applications.universityId)).innerJoin(programmes, eq(programmes.id, applications.programmeId)).innerJoin(users, eq(users.id, applications.userId)).where(eq(applications.id, id));
  if (!row) notFound();
  const events = await db.select().from(applicationEvents).where(eq(applicationEvents.applicationId, id)).orderBy(applicationEvents.createdAt);
  const [sub] = await db.select().from(submissionRecords).where(eq(submissionRecords.applicationId, id));
  const [snap] = await db.select().from(applicationSnapshots).where(eq(applicationSnapshots.applicationId, id));
  await audit({ actorUserId: s.user.id, action: "admin.view_application", entityType: "application", entityId: id });
  return (
    <>
      <Link href="/admin/applications" className="text-sm text-muted hover:text-ink">← Applications</Link>
      <div className="mt-2"><PageHeader title={row.a.reference} description={`${row.uni} · ${row.prog} · ${row.email}`} action={<StatusBadge status={row.a.status} />} /></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Timeline" />
          <ol className="space-y-3 p-5 text-sm">
            {events.map((e) => <li key={e.id}><p className="font-medium">{STATUS_LABEL[e.toStatus as AppStatus]}</p><p className="text-xs text-muted">{fmtDateTime(e.createdAt)} · {EVIDENCE_LABEL[e.evidence as Evidence]}{e.note ? ` · ${e.note}` : ""}</p></li>)}
          </ol>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Official submission" />
            <div className="space-y-1 p-5 text-sm">
              <p><span className="text-muted">Official reference:</span> {sub?.officialReference ?? "—"}</p>
              <p><span className="text-muted">Evidence:</span> {sub ? EVIDENCE_LABEL[sub.evidence as Evidence] : "—"}</p>
              <p><span className="text-muted">Acknowledgement uploaded:</span> {sub?.acknowledgementDocumentId ? "Yes" : "No"}</p>
              <p><span className="text-muted">Snapshot hash:</span> <span className="font-mono text-xs">{snap?.contentHash ?? "not finalised"}</span></p>
            </div>
          </Card>
          {s.permissions.has("applications.update_status") && (
            <Card>
              <CardHeader title="Record university-confirmed status" description="Use only when the university itself confirmed the status (email, partner portal, official letter)." />
              <div className="p-5">
                <ActionForm action={`/api/admin/applications/${id}/status`} submit="Record status">
                  <Field label="New status" htmlFor="to"><Select id="to" name="to">{["university_verified", "under_review", "shortlisted", "interview_scheduled", "accepted", "rejected", "waitlisted"].map((x) => <option key={x} value={x}>{STATUS_LABEL[x as AppStatus]}</option>)}</Select></Field>
                  <Field label="How was this confirmed?" htmlFor="note"><Textarea id="note" name="note" required minLength={10} placeholder="e.g. Email from admissions@… on 3 Jan confirming receipt of application 2027-1234" /></Field>
                </ActionForm>
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
