import { notFound } from "next/navigation";
import { Workspace } from "@/components/forms/Workspace";
import { NextSteps } from "@/components/applications/NextSteps";
import { loadWorkspace } from "@/lib/applications/service";
import { EDITABLE, type AppStatus } from "@/lib/applications/status";
import { studentPage } from "@/lib/auth/guards";
import { HttpError } from "@/lib/http";

export const metadata = { title: "Application workspace" };

export default async function WorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const s = await studentPage();
  const { id } = await params;
  let w;
  try {
    w = await loadWorkspace(s.user.id, id);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }
  const paid = w.payments.find((p) => p.status === "paid" || p.status === "partially_refunded");
  return (
    <>
      <NextSteps applicationId={w.application.id} status={w.application.status} />
      <Workspace
        applicationId={w.application.id}
        reference={w.application.reference}
        status={w.application.status}
        universityName={w.university.name}
        programmeName={w.programme.name}
        deadline={w.programme.deadline}
        formVersion={w.version.version}
        admissionCycle={w.version.admissionCycle}
        upgradeAvailable={w.upgradeAvailable ? { version: w.upgradeAvailable.version } : null}
        editable={EDITABLE.includes(w.application.status as AppStatus)}
        definition={w.definition}
        answers={w.answers}
        provenance={w.provenance}
        revision={w.revision}
        documents={w.documents}
        paymentStatus={paid ? "paid" : null}
      />
    </>
  );
}
