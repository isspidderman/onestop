"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/client";
import type { DocumentRef } from "@/lib/form-engine";

export function SubmissionTracker({ applicationId, status, officialReference, acknowledgements }: { applicationId: string; status: string; officialReference: string | null; acknowledgements: DocumentRef[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const canReport = ["awaiting_official_submission", "student_reported_submitted"].includes(status);

  async function report(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/applications/${applicationId}/submission`, { body: { officialReference: new FormData(e.currentTarget).get("ref") } });
      setMsg({ tone: "green", text: "Recorded. Status: student reports submitted." });
      router.refresh();
    } catch (er) {
      setMsg({ tone: "red", text: (er as Error).message });
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("category", "application_acknowledgement");
      const r = await api<{ document: { id: string } }>("/api/documents", { form });
      await api(`/api/applications/${applicationId}/acknowledgement`, { body: { documentId: r.document.id } });
      setMsg({ tone: "green", text: "Proof uploaded. Status: submission proof uploaded." });
      router.refresh();
    } catch (er) {
      setMsg({ tone: "red", text: (er as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (!canReport && status !== "submission_proof_uploaded") {
    return <p className="text-sm text-muted">{status === "payment_pending" ? "Pay the OneStop fee first." : "Submission details are recorded."}</p>;
  }
  return (
    <div className="space-y-5">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      {canReport && (
        <form onSubmit={report} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1"><Field label="Official application number" htmlFor="ref" hint="Exactly as shown by the university."><Input id="ref" name="ref" defaultValue={officialReference ?? ""} required minLength={3} maxLength={60} /></Field></div>
          <Button disabled={busy}>Save number</Button>
        </form>
      )}
      {canReport && (
        <div>
          <p className="text-sm font-medium">Acknowledgement / confirmation</p>
          <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-line bg-white px-4 py-3 text-sm font-medium text-brand-700">
            <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png" disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            {busy ? "Uploading…" : "Upload acknowledgement (PDF / image)"}
          </label>
          {acknowledgements.length > 0 && <p className="mt-1 text-xs text-muted">{acknowledgements.length} acknowledgement file(s) in your vault.</p>}
        </div>
      )}
      {status === "submission_proof_uploaded" && <Alert tone="green">Proof uploaded. A OneStop admin will mark the application university-verified once the university confirms it.</Alert>}
    </div>
  );
}
