"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Badge, Button, Card, CardHeader, Select } from "@/components/ui";
import { api } from "@/lib/client";
import type { DocumentRef } from "@/lib/form-engine";
import { categoryLabel, DOCUMENT_CATEGORIES, MAX_FILE_BYTES } from "@/lib/storage/files";

const scanBadge = (s: DocumentRef["scanStatus"]) =>
  s === "clean" ? <Badge tone="green">Scanned clean</Badge> : s === "skipped" ? <Badge>Basic checks passed</Badge> : s === "pending" ? <Badge tone="amber">Scanning</Badge> : s === "infected" ? <Badge tone="red">Blocked</Badge> : <Badge tone="amber">Scan error</Badge>;

export function DocumentVault({ initial }: { initial: DocumentRef[] }) {
  const router = useRouter();
  const [category, setCategory] = useState("marksheet_10");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  const [history, setHistory] = useState<{ id: string; rows: { action: string; at: string }[] } | null>(null);

  async function upload(file: File, replaceId?: string, cat = category) {
    if (file.size > MAX_FILE_BYTES) return setMsg({ tone: "red", text: "Files must be 5 MB or smaller" });
    setBusy(true);
    const form = new FormData();
    form.set("file", file);
    form.set("category", cat);
    if (replaceId) form.set("replaceId", replaceId);
    try {
      await api("/api/documents", { form });
      setMsg({ tone: "green", text: replaceId ? "Document replaced. The old version is kept for applications that already use it." : "Uploaded." });
      router.refresh();
    } catch (e) {
      setMsg({ tone: "red", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  async function preview(id: string) {
    // Open the tab synchronously (popup blockers), then point it at the short-lived link.
    // "noopener" would make window.open return null, so the opener is cut manually instead.
    const w = window.open("about:blank", "_blank");
    if (w) w.opener = null;
    try {
      const r = await api<{ url: string }>(`/api/documents/${id}/link`, { body: {} });
      if (w) w.location.replace(r.url);
      else window.location.assign(r.url);
    } catch (e) {
      w?.close();
      setMsg({ tone: "red", text: (e as Error).message });
    }
  }

  const grouped = DOCUMENT_CATEGORIES.map((c) => ({ ...c, docs: initial.filter((d) => d.category === c.key) })).filter((g) => g.docs.length);

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1.5 block text-sm font-medium" htmlFor="cat">Document type</label>
            <Select id="cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              {DOCUMENT_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </Select>
          </div>
          <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800">
            <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
            {busy ? "Uploading…" : "Upload file"}
          </label>
        </div>
        <p className="mt-2 text-xs text-muted">PDF, JPG or PNG up to 5 MB. File type is checked from its contents, and every file is security-scanned.</p>
        {msg && <div className="mt-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
      </Card>

      {grouped.length === 0 && <p className="text-sm text-muted">Your vault is empty.</p>}
      {grouped.map((g) => (
        <Card key={g.key}>
          <CardHeader title={g.label} />
          <ul className="divide-y divide-line">
            {g.docs.map((d) => (
              <li key={d.id} className="px-5 py-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{d.name}</p>
                    <p className="text-xs text-muted">Uploaded {new Date(d.createdAt).toLocaleString("en-IN")} · {scanBadge(d.scanStatus)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-sm">
                    <Button variant="secondary" onClick={() => preview(d.id)}>Preview</Button>
                    <label className="inline-flex cursor-pointer items-center rounded-lg border border-line bg-white px-3 py-2 font-medium hover:bg-slate-50">
                      <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f, d.id, d.category); }} />
                      Replace
                    </label>
                    <Button variant="ghost" onClick={async () => { const r = await api<{ history: { action: string; at: string }[] }>(`/api/documents/${d.id}`); setHistory({ id: d.id, rows: r.history }); }}>History</Button>
                    <Button variant="ghost" className="text-red-600" onClick={async () => { try { await api(`/api/documents/${d.id}`, { method: "DELETE" }); router.refresh(); } catch (e) { setMsg({ tone: "red", text: (e as Error).message }); } }}>Delete</Button>
                  </div>
                </div>
                {history?.id === d.id && (
                  <ul className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-muted">
                    {history.rows.map((h, i) => <li key={i}>{new Date(h.at).toLocaleString("en-IN")} — {h.action}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ))}
      <p className="text-xs text-muted">Labels: {DOCUMENT_CATEGORIES.slice(0, 3).map((c) => categoryLabel(c.key)).join(", ")} and more.</p>
    </div>
  );
}
