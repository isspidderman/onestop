import { Alert, ButtonLink } from "@/components/ui";

/** One clear next action for finalised applications. */
export function NextSteps({ applicationId, status }: { applicationId: string; status: string }) {
  const base = `/dashboard/applications/${applicationId}`;
  const map: Record<string, { title: string; body: string; href: string; cta: string } | undefined> = {
    payment_pending: { title: "Next: pay the ₹20 OneStop service fee", body: "Your application is finalised. The university's own application fee is paid separately on its portal.", href: `${base}/pay`, cta: "Pay ₹20" },
    awaiting_official_submission: { title: "Next: submit on the university's official portal", body: "OneStop has prepared everything. This is not yet an official submission.", href: `${base}/submit`, cta: "Open submission guide" },
    student_reported_submitted: { title: "Upload your official acknowledgement", body: "You told us you submitted. Upload the confirmation page or email so your status is document-supported.", href: `${base}/submit`, cta: "Upload proof" },
  };
  const step = map[status];
  if (!step) return null;
  return (
    <div className="mb-6">
      <Alert tone="green" title={step.title}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span>{step.body}</span>
          <ButtonLink href={step.href} variant="accent">{step.cta}</ButtonLink>
        </div>
      </Alert>
    </div>
  );
}
