"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { api } from "@/lib/client";

export function FinalizeButton({ applicationId, ready, errorCount }: { applicationId: string; ready: boolean; errorCount: number }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!ready) return <Alert tone="amber" title={`${errorCount} item(s) still need attention`}>Go back to the workspace to complete them before finalising.</Alert>;
  return (
    <Card className="p-5">
      <h2 className="font-semibold">Finalise this application</h2>
      <p className="mt-1 text-sm text-muted">After finalising, answers are locked and a permanent snapshot is saved. Profile changes later will not alter it.</p>
      {err && <div className="mt-3"><Alert tone="red">{err}</Alert></div>}
      <label className="mt-4 flex gap-2 text-sm"><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} /> I have reviewed every answer above.</label>
      <Button
        className="mt-4"
        variant="accent"
        disabled={!confirm || busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            await api(`/api/applications/${applicationId}/finalize`, { body: {} });
            router.push(`/dashboard/applications/${applicationId}/pay`);
            router.refresh();
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? "Finalising…" : "Finalise and continue to payment"}
      </Button>
    </Card>
  );
}
