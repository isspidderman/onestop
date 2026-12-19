import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmissionTracker } from "@/components/applications/SubmissionTracker";
import { StatusBadge } from "@/components/applications/StatusBadge";
import { Alert, Card, fmtDateTime, PageHeader } from "@/components/ui";
import { loadWorkspace } from "@/lib/applications/service";
import { EVIDENCE_LABEL, STATUS_LABEL, type AppStatus, type Evidence } from "@/lib/applications/status";
import { studentPage } from "@/lib/auth/guards";
import { HttpError } from "@/lib/http";
import { safeExternalUrl } from "@/lib/security/url";

export const metadata = { title: "Official submission" };

export default async function Submit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string }> }) {
  const s = await studentPage();
  const { id } = await params;
  const sp = await searchParams;
  let w;
  try {
    w = await loadWorkspace(s.user.id, id);
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  const portal = safeExternalUrl(w.university.applicationPortalUrl) ?? safeExternalUrl(w.university.website);
  const ack = w.documents.filter((d) => d.category === "application_acknowledgement");
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/dashboard/applications/${id}`} className="text-sm text-muted hover:text-ink">← Back to application</Link>
      <div className="mt-3"><PageHeader title="Submit on the official portal" description={`${w.university.name} · ${w.programme.name}`} action={<StatusBadge status={w.application.status} />} /></div>
      {sp.paid && <div className="mb-4"><Alert tone="green" title="Payment received">Your receipt is in Payments. Next, submit your application on the university&apos;s portal.</Alert></div>}
      <Alert tone="amber" title="Your application has not been submitted to the university yet">
        {w.university.name} does not have an authorised OneStop integration, so the final submission happens on its official portal. We never log in to university portals on your behalf.
      </Alert>
      <Card className="mt-6 p-6">
        <ol className="space-y-5 text-sm">
          <li><p className="font-semibold">1. Open your preparation record</p><p className="text-muted">Every answer, in order. Keep it open next to the portal. <Link href={`/dashboard/applications/${id}/review`} className="text-brand-700 underline" target="_blank">Open review copy</Link></p></li>
          <li><p className="font-semibold">2. Go to the official portal</p>{portal ? <a href={portal} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-block rounded-lg bg-navy-900 px-4 py-2 font-medium text-white">Open official portal ↗</a> : <p className="text-muted">The official portal link has not been verified yet. Find it on the university&apos;s website.</p>}<p className="mt-1 text-xs text-muted">Pay the university&apos;s own application fee there.</p></li>
          <li><p className="font-semibold">3. Record your official application number</p><p className="text-muted">and upload the acknowledgement page or email so your status is backed by proof.</p></li>
        </ol>
        <div className="mt-6 border-t border-line pt-6">
          <SubmissionTracker applicationId={id} status={w.application.status} officialReference={w.submission?.officialReference ?? null} acknowledgements={ack} />
        </div>
      </Card>
      <Card className="mt-6 p-6">
        <h2 className="font-semibold">Timeline</h2>
        <ol className="mt-4 space-y-3 border-l border-line pl-5 text-sm">
          {w.events.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-brand-500" />
              <p className="font-medium">{STATUS_LABEL[e.toStatus as AppStatus]}</p>
              <p className="text-xs text-muted">{fmtDateTime(e.createdAt)} · {EVIDENCE_LABEL[e.evidence as Evidence]}{e.note ? ` · ${e.note}` : ""}</p>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
