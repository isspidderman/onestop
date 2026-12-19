"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { api, ApiError } from "@/lib/client";

export function AddToBasket({ programmeId }: { programmeId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function add() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ id: string }>("/api/applications", { body: { programmeId } });
      router.push(`/dashboard/applications/${r.id}`);
    } catch (e) {
      const ex = e as ApiError;
      const existing = (ex.details as { applicationId?: string } | undefined)?.applicationId;
      if (existing) router.push(`/dashboard/applications/${existing}`);
      else setErr(ex.message);
      setBusy(false);
    }
  }
  return (
    <div className="text-right">
      <Button variant="accent" onClick={add} disabled={busy}>{busy ? "Adding…" : "Add to basket & start"}</Button>
      {err && <p className="mt-1 max-w-56 text-xs text-red-600">{err}</p>}
    </div>
  );
}
