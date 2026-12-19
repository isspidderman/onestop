"use client";

import { useState } from "react";
import { Badge, Button, Input, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { api } from "@/lib/client";
import {
  isFieldRequired,
  isFieldVisible,
  type Answers,
  type AnswerValue,
  type DocumentRef,
  type FieldDefinition,
  type FieldError,
  type FieldProvenance,
  type Provenance,
  type RowValue,
  type SectionDefinition,
} from "@/lib/form-engine";

export interface RendererProps {
  section: SectionDefinition;
  answers: Answers;
  provenance: Provenance;
  documents: DocumentRef[];
  errors: FieldError[];
  showErrors: boolean;
  readOnly?: boolean;
  onChange: (fieldId: string, value: AnswerValue) => void;
  onDocumentUploaded?: (doc: DocumentRef) => void;
}

/** Renders any section of any university's form from its definition. */
export function FormSection(p: RendererProps) {
  const visible = p.section.fields.filter((f) => isFieldVisible(f, p.answers));
  return (
    <div className="space-y-6">
      {visible.map((f) => (
        <FieldBlock key={f.id} field={f} {...p} />
      ))}
    </div>
  );
}

function ProvenanceTag({ prov, onUseProfile, readOnly }: { prov?: FieldProvenance; onUseProfile?: () => void; readOnly?: boolean }) {
  if (!prov) return null;
  switch (prov.status) {
    case "auto":
      return <Badge tone="teal" className="shrink-0">Auto-filled from profile</Badge>;
    case "edited":
      return <Badge tone="blue" className="shrink-0">Edited by you</Badge>;
    case "missing":
      return <Badge tone="amber" className="shrink-0">Needs your input</Badge>;
    case "uncertain":
      return <Badge tone="amber" className="shrink-0" >Check manually</Badge>;
    case "conflict":
      return (
        <span className="flex shrink-0 items-center gap-2">
          <Badge tone="red">Differs from profile</Badge>
          {!readOnly && onUseProfile && prov.profileValue !== undefined && (
            <button type="button" onClick={onUseProfile} className="text-xs font-medium text-brand-700 underline">Use profile value</button>
          )}
        </span>
      );
    default:
      return null;
  }
}

function FieldBlock(p: RendererProps & { field: FieldDefinition }) {
  const { field: f, answers, provenance, errors, showErrors, readOnly } = p;
  if (f.type === "info") {
    return (
      <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <p className="font-medium">{f.label}</p>
        {f.content && <p className="mt-0.5 whitespace-pre-line">{f.content}</p>}
      </div>
    );
  }
  const required = isFieldRequired(f, answers);
  const prov = provenance[f.id];
  const fieldErrors = errors.filter((e) => e.fieldId === f.id && e.row === undefined);
  const err = showErrors || (answers[f.id] !== undefined && answers[f.id] !== "") ? fieldErrors[0]?.message : undefined;
  const inputId = `f_${f.id}`;

  if (f.type === "declaration" || f.type === "consent" || f.type === "checkbox") {
    return (
      <div id={`field-${f.id}`}>
        <label className={cn("flex gap-3 rounded-lg border p-4 text-sm", err ? "border-red-300 bg-red-50/40" : "border-line bg-white")}>
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#0891a2]" checked={answers[f.id] === true} disabled={readOnly} onChange={(e) => p.onChange(f.id, e.target.checked)} />
          <span>
            {f.type === "declaration" && <span className="block font-medium">{f.label}</span>}
            <span className={f.type === "declaration" ? "text-muted" : ""}>{f.type === "declaration" ? f.content : f.label}</span>
            {required && f.type !== "declaration" && <span className="text-red-600"> *</span>}
          </span>
        </label>
        {err && <p className="mt-1 text-xs font-medium text-red-600">{err}</p>}
      </div>
    );
  }

  return (
    <div id={`field-${f.id}`}>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-medium text-ink">
          {f.label}
          {required && <span className="ml-0.5 text-red-600">*</span>}
        </label>
        <ProvenanceTag prov={prov} readOnly={readOnly} onUseProfile={() => p.onChange(f.id, prov?.profileValue)} />
      </div>
      {f.description && <p className="mb-2 text-xs text-muted">{f.description}</p>}
      <Control {...p} id={inputId} hasError={!!err} />
      {prov?.status === "uncertain" && prov.reason && <p className="mt-1 text-xs text-amber-700">{prov.reason}</p>}
      {prov?.status === "conflict" && prov.profileValue !== undefined && (
        <p className="mt-1 text-xs text-muted">Profile has: <span className="font-medium">{display(prov.profileValue, f)}</span></p>
      )}
      {err && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{err}</p>}
    </div>
  );
}

function display(v: AnswerValue, f: FieldDefinition): string {
  if (Array.isArray(v)) return v.map((x) => (typeof x === "string" ? (f.options?.find((o) => o.value === x)?.label ?? x) : "")).join(", ");
  if (typeof v === "string" && f.options) return f.options.find((o) => o.value === v)?.label ?? v;
  return v === null || v === undefined ? "" : String(v);
}

function Control(p: RendererProps & { field: FieldDefinition; id: string; hasError: boolean; row?: RowValue; onRowChange?: (v: AnswerValue) => void }) {
  const { field: f, readOnly, id, hasError } = p;
  const value = p.row ? p.row[f.id] : p.answers[f.id];
  const set = (v: AnswerValue) => (p.onRowChange ? p.onRowChange(v) : p.onChange(f.id, v));
  const errCls = hasError ? "border-red-300 focus:border-red-500 focus:ring-red-500/20" : "";

  switch (f.type) {
    case "text":
    case "email":
    case "phone":
      return <Input id={id} className={errCls} type={f.type === "email" ? "email" : f.type === "phone" ? "tel" : "text"} value={(value as string) ?? ""} placeholder={f.placeholder} disabled={readOnly} maxLength={f.validation?.maxLength ?? 300} onChange={(e) => set(e.target.value)} />;
    case "textarea": {
      const s = (value as string) ?? "";
      return (
        <div>
          <Textarea id={id} className={errCls} value={s} placeholder={f.placeholder} disabled={readOnly} maxLength={f.validation?.maxLength ?? 5000} rows={6} onChange={(e) => set(e.target.value)} />
          <p className="mt-1 text-right text-xs text-muted">{s.trim().length} characters{f.validation?.minLength ? ` (min ${f.validation.minLength})` : ""}</p>
        </div>
      );
    }
    case "number":
      return <Input id={id} className={cn("max-w-xs", errCls)} type="number" inputMode="decimal" step="any" value={value === undefined || value === null ? "" : String(value)} placeholder={f.placeholder} disabled={readOnly} onChange={(e) => set(e.target.value === "" ? null : Number(e.target.value))} />;
    case "date":
      return <Input id={id} className={cn("max-w-xs", errCls)} type="date" value={(value as string) ?? ""} disabled={readOnly} onChange={(e) => set(e.target.value || null)} />;
    case "select":
      return (
        <Select id={id} className={cn("max-w-md", errCls)} value={(value as string) ?? ""} disabled={readOnly} onChange={(e) => set(e.target.value || null)}>
          <option value="">Select…</option>
          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      );
    case "radio":
      return (
        <div className="flex flex-wrap gap-2" role="radiogroup" id={id}>
          {f.options?.map((o) => (
            <label key={o.value} className={cn("cursor-pointer rounded-lg border px-3 py-2 text-sm", value === o.value ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line bg-white hover:bg-slate-50", readOnly && "cursor-default")}>
              <input type="radio" className="sr-only" name={id} value={o.value} checked={value === o.value} disabled={readOnly} onChange={() => set(o.value)} />
              {o.label}
            </label>
          ))}
        </div>
      );
    case "multiselect": {
      const arr = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div className="grid gap-2 sm:grid-cols-2" id={id}>
          {f.options?.map((o) => (
            <label key={o.value} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", arr.includes(o.value) ? "border-brand-500 bg-brand-50" : "border-line bg-white")}>
              <input type="checkbox" className="accent-[#0891a2]" checked={arr.includes(o.value)} disabled={readOnly} onChange={(e) => set(e.target.checked ? [...arr, o.value] : arr.filter((x) => x !== o.value))} />
              {o.label}
            </label>
          ))}
        </div>
      );
    }
    case "file":
      return <FileControl {...p} value={value as string | undefined} set={set} />;
    case "repeater":
      return <Repeater {...p} />;
    default:
      return null;
  }
}

function FileControl(p: RendererProps & { field: FieldDefinition; value?: string; set: (v: AnswerValue) => void }) {
  const cat = p.field.document?.category ?? "other";
  const options = p.documents.filter((d) => d.category === cat && d.scanStatus !== "infected");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const selected = p.documents.find((d) => d.id === p.value);

  async function upload(file: File) {
    setBusy(true);
    setErr(null);
    const form = new FormData();
    form.set("file", file);
    form.set("category", cat);
    try {
      const r = await api<{ document: { id: string; category: string; name: string; scanStatus: DocumentRef["scanStatus"] } }>("/api/documents", { form });
      const doc: DocumentRef = { ...r.document, createdAt: new Date().toISOString() };
      p.onDocumentUploaded?.(doc);
      p.set(doc.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-dashed border-line bg-white p-3">
      {options.length > 0 ? (
        <Select value={p.value ?? ""} disabled={p.readOnly} onChange={(e) => p.set(e.target.value || null)} className="max-w-md">
          <option value="">Choose from your vault…</option>
          {options.map((d) => (
            <option key={d.id} value={d.id}>{d.name} · {new Date(d.createdAt).toLocaleDateString("en-IN")}</option>
          ))}
        </Select>
      ) : (
        <p className="text-sm text-muted">No matching document in your vault yet.</p>
      )}
      {selected && selected.scanStatus === "skipped" && <p className="mt-1 text-xs text-muted">Passed basic file checks (antivirus scan not configured in this environment).</p>}
      {!p.readOnly && (
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-brand-700">
          <input type="file" className="sr-only" accept={(p.field.document?.accept ?? ["application/pdf", "image/jpeg", "image/png"]).join(",")} disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          {busy ? "Uploading…" : "Upload new file"}
          <span className="font-normal text-muted">PDF, JPG or PNG · max {p.field.document?.maxSizeMb ?? 5} MB</span>
        </label>
      )}
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
}

function Repeater(p: RendererProps & { field: FieldDefinition }) {
  const rows = Array.isArray(p.answers[p.field.id]) ? (p.answers[p.field.id] as RowValue[]) : [];
  const max = p.field.maxItems ?? 50;
  const update = (i: number, childId: string, v: AnswerValue) => {
    const next = rows.map((r, idx) => (idx === i ? { ...r, [childId]: v } : r));
    p.onChange(p.field.id, next);
  };
  const rowErrors = p.errors.filter((e) => e.fieldId === p.field.id && e.row !== undefined);
  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <div key={i} className="rounded-lg border border-line bg-slate-50/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-medium capitalize">{p.field.itemLabel ?? "Entry"} {i + 1}</p>
            {!p.readOnly && <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => p.onChange(p.field.id, rows.filter((_, idx) => idx !== i))}>Remove</button>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {(p.field.fields ?? []).filter((c) => isFieldVisible(c, p.answers, row)).map((c) => {
              const e = rowErrors.find((x) => x.row === i && x.childId === c.id);
              const show = p.showErrors || (row[c.id] !== undefined && row[c.id] !== "");
              return (
                <div key={c.id}>
                  <label className="mb-1 block text-xs font-medium text-muted">{c.label}{isFieldRequired(c, p.answers, row) && <span className="text-red-600">*</span>}</label>
                  <Control {...p} field={c} id={`f_${p.field.id}_${i}_${c.id}`} hasError={!!(e && show)} row={row} onRowChange={(v) => update(i, c.id, v)} />
                  {e && show && <p className="mt-1 text-xs text-red-600">{e.message}</p>}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {!p.readOnly && rows.length < max && (
        <Button type="button" variant="secondary" onClick={() => p.onChange(p.field.id, [...rows, {}])}>+ Add {p.field.itemLabel ?? "entry"}</Button>
      )}
    </div>
  );
}
