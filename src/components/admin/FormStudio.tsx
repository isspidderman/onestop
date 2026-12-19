"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { FormSection } from "@/components/forms/FormRenderer";
import { Alert, Badge, Button, Card, CardHeader, Field, Input, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { api } from "@/lib/client";
import {
  computeProgress,
  diffDefinitions,
  syncWithProfile,
  type Answers,
  type Condition,
  type FieldDefinition,
  type FieldType,
  type FormDefinition,
  type Provenance,
  type SectionDefinition,
} from "@/lib/form-engine";

interface Version {
  id: string;
  version: number;
  status: "draft" | "published" | "archived";
  admissionCycle: string;
  publishedAt: string | null;
  updatedAt: string;
  publishedBy: string | null;
  changeNote: string | null;
  definition: FormDefinition;
  applications: number;
}

interface Props {
  formId: string;
  canPublish: boolean;
  versions: Version[];
  history: { id: string; action: string; at: string; actor: string }[];
  profilePaths: { path: string; label: string; type: string }[];
  documentCategories: { key: string; label: string }[];
}

const FIELD_TYPES: FieldType[] = ["text", "textarea", "email", "phone", "number", "date", "select", "radio", "checkbox", "multiselect", "file", "info", "declaration", "consent", "repeater"];

/** A sample profile used only to test mappings in the preview. */
const SAMPLE_PROFILE = {
  personal: { full_name: "Test Student Sharma", date_of_birth: "2008-05-20", gender: "male", nationality: "Indian", category: "GEN" },
  contact: { email: "test.student@example.com", phone: "9000000001" },
  address: { line1: "1 Test Lane", city: "Pune", state: "Maharashtra", pincode: "411001", country: "India" },
  guardian: { father_name: "Test Father", mother_name: "Test Mother", primary_phone: "9000000002" },
  class10: { board: "CBSE", passing_year: 2024, percentage: 88 },
  class12: { board: "STATE", stream: "science_pcm", result_status: "passed", percentage: 81, pcm_percentage: 84.33, subjects: [{ subject: "Physics", marks_obtained: 80, max_marks: 100 }, { subject: "Chemistry", marks_obtained: 83, max_marks: 100 }, { subject: "Mathematics", marks_obtained: 90, max_marks: 100 }, { subject: "English", marks_obtained: 78, max_marks: 100 }, { subject: "Hindi", marks_obtained: 74, max_marks: 100 }] },
  exams: [{ exam: "JEE_MAIN", year: 2026, percentile: 92.5 }, { exam: "CUET_UG", year: 2026, score: 640, roll_number: "CUET0001" }],
  achievements: [{ kind: "sports", title: "District football", level: "district", year: 2025 }],
};

export function FormStudio(props: Props) {
  const router = useRouter();
  const draft = props.versions.find((v) => v.status === "draft");
  const [selectedId, setSelectedId] = useState<string>(draft?.id ?? props.versions[0]?.id);
  const selected = props.versions.find((v) => v.id === selectedId) ?? props.versions[0];
  const [msg, setMsg] = useState<{ tone: "green" | "red" | "amber"; text: string; issues?: { path: string; message: string }[] } | null>(null);
  const [compare, setCompare] = useState<string[]>([]);

  async function act(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn();
      setMsg({ tone: "green", text: ok });
      router.refresh();
    } catch (e) {
      const err = e as Error & { details?: unknown };
      setMsg({ tone: "red", text: err.message, issues: Array.isArray(err.details) ? (err.details as { path: string; message: string }[]) : undefined });
    }
  }

  const diff = useMemo(() => {
    if (compare.length !== 2) return null;
    const [a, b] = compare.map((id) => props.versions.find((v) => v.id === id)!).sort((x, y) => x.version - y.version);
    return { a, b, d: diffDefinitions(a.definition, b.definition) };
  }, [compare, props.versions]);

  return (
    <div className="space-y-6">
      {msg && (
        <Alert tone={msg.tone} title={msg.text}>
          {msg.issues && <ul className="mt-1 list-disc pl-5">{msg.issues.slice(0, 15).map((i, k) => <li key={k}><code className="text-xs">{i.path}</code> {i.message}</li>)}</ul>}
        </Alert>
      )}

      <Card>
        <CardHeader title="Versions" description="Tick two versions to compare them." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line bg-slate-50 text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="px-4 py-2"></th><th className="px-4 py-2">Version</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Cycle</th><th className="px-4 py-2">Published</th><th className="px-4 py-2">Apps</th><th className="px-4 py-2">Change note</th><th className="px-4 py-2"></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {props.versions.map((v) => (
                <tr key={v.id} className={cn(v.id === selected?.id && "bg-brand-50/40")}>
                  <td className="px-4 py-2"><input type="checkbox" aria-label={`Compare v${v.version}`} checked={compare.includes(v.id)} onChange={(e) => setCompare(e.target.checked ? [...compare.slice(-1), v.id] : compare.filter((x) => x !== v.id))} /></td>
                  <td className="px-4 py-2 font-medium">v{v.version}</td>
                  <td className="px-4 py-2"><Badge tone={v.status === "published" ? "green" : v.status === "draft" ? "amber" : "neutral"}>{v.status}</Badge></td>
                  <td className="px-4 py-2">{v.admissionCycle}</td>
                  <td className="px-4 py-2 text-xs text-muted">{v.publishedAt ? `${new Date(v.publishedAt).toLocaleDateString("en-IN")} by ${v.publishedBy ?? "seed"}` : `updated ${new Date(v.updatedAt).toLocaleDateString("en-IN")}`}</td>
                  <td className="px-4 py-2">{v.applications}</td>
                  <td className="max-w-56 truncate px-4 py-2 text-muted">{v.changeNote}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <Button variant="ghost" onClick={() => setSelectedId(v.id)}>{v.status === "draft" ? "Edit" : "View"}</Button>
                    {v.status !== "draft" && !draft && <Button variant="ghost" onClick={() => act(() => api(`/api/admin/forms/versions/${v.id}/new-draft`, { body: {} }), "Draft created")}>New draft from this</Button>}
                    {v.status === "published" && props.canPublish && <Button variant="ghost" onClick={() => act(() => api(`/api/admin/forms/versions/${v.id}/archive`, { body: {} }), "Archived. Students can no longer start this form; existing applications are unaffected.")}>Archive</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {diff && <DiffView a={diff.a} b={diff.b} d={diff.d} />}

      {selected && (
        <Editor
          key={selected.id + selected.updatedAt}
          version={selected}
          canPublish={props.canPublish}
          profilePaths={props.profilePaths}
          documentCategories={props.documentCategories}
          publishedDef={props.versions.find((v) => v.status === "published")?.definition}
          onMessage={setMsg}
          onDone={() => router.refresh()}
        />
      )}

      <Card>
        <CardHeader title="Change history" />
        <ul className="divide-y divide-line text-sm">
          {props.history.length === 0 && <li className="px-5 py-3 text-muted">No changes recorded yet.</li>}
          {props.history.map((h) => <li key={h.id} className="flex justify-between px-5 py-2"><span>{h.action.replace("form.", "").replace("_", " ")} · <span className="text-muted">{h.actor}</span></span><span className="text-muted">{new Date(h.at).toLocaleString("en-IN")}</span></li>)}
        </ul>
      </Card>
    </div>
  );
}

function DiffView({ a, b, d }: { a: Version; b: Version; d: ReturnType<typeof diffDefinitions> }) {
  const tone = { added: "green", removed: "red", changed: "amber", moved: "blue" } as const;
  return (
    <Card>
      <CardHeader title={`Changes from v${a.version} to v${b.version}`} description={`${d.fields.length} field change(s), ${d.sections.length} section change(s), ${d.breakingCount} that may affect existing drafts`} />
      <ul className="divide-y divide-line text-sm">
        {d.sections.map((s, i) => <li key={`s${i}`} className="flex items-center gap-3 px-5 py-2"><Badge tone={tone[s.kind]}>{s.kind}</Badge><span>Section <b>{s.title}</b>{s.properties ? ` (${s.properties.join(", ")})` : ""}</span></li>)}
        {d.fields.map((f, i) => (
          <li key={`f${i}`} className="flex flex-wrap items-center gap-3 px-5 py-2">
            <Badge tone={tone[f.kind]}>{f.kind}</Badge>
            <span><b>{f.label}</b> <code className="text-xs text-muted">{f.fieldId}</code> in {f.sectionId}{f.fromSection ? ` (from ${f.fromSection})` : ""}{f.properties ? ` · ${f.properties.join(", ")}` : ""}</span>
            {f.breaking && <Badge tone="red">affects drafts</Badge>}
          </li>
        ))}
        {d.fields.length + d.sections.length === 0 && <li className="px-5 py-3 text-muted">No differences.</li>}
      </ul>
    </Card>
  );
}

function Editor({ version, canPublish, profilePaths, documentCategories, publishedDef, onMessage, onDone }: { version: Version; canPublish: boolean; profilePaths: Props["profilePaths"]; documentCategories: Props["documentCategories"]; publishedDef?: FormDefinition; onMessage: (m: { tone: "green" | "red" | "amber"; text: string; issues?: { path: string; message: string }[] } | null) => void; onDone: () => void }) {
  const readOnly = version.status !== "draft";
  const [def, setDef] = useState<FormDefinition>(version.definition);
  const [tab, setTab] = useState<"builder" | "preview" | "json">("builder");
  const [sIdx, setSIdx] = useState(0);
  const [fIdx, setFIdx] = useState<number | null>(null);
  const [json, setJson] = useState(() => JSON.stringify(version.definition, null, 2));
  const [note, setNote] = useState("");
  const [dirty, setDirty] = useState(false);
  const section = def.sections[sIdx];

  const update = (fn: (d: FormDefinition) => void) => {
    const next = structuredClone(def);
    fn(next);
    setDef(next);
    setJson(JSON.stringify(next, null, 2));
    setDirty(true);
  };

  async function save() {
    try {
      const r = await api<{ ok: boolean; issues?: { path: string; message: string }[] }>(`/api/admin/forms/versions/${version.id}`, { method: "PUT", body: { definition: def } });
      if (r.ok) {
        setDirty(false);
        onMessage({ tone: "green", text: "Draft saved and validated" });
        onDone();
      }
    } catch (e) {
      const err = e as Error & { details?: unknown; status?: number };
      onMessage({ tone: "red", text: "The form has problems to fix before it can be saved", issues: (err as { details?: { path: string; message: string }[] }).details });
    }
  }
  async function publish() {
    if (dirty) return onMessage({ tone: "amber", text: "Save the draft before publishing" });
    try {
      await api(`/api/admin/forms/versions/${version.id}/publish`, { body: { changeNote: note } });
      onMessage({ tone: "green", text: `v${version.version} published. New applications use it; existing applications keep their version.` });
      onDone();
    } catch (e) {
      const err = e as Error & { details?: { path: string; message: string }[] };
      onMessage({ tone: "red", text: err.message, issues: err.details });
    }
  }

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">v{version.version} {readOnly ? <Badge>{version.status} · read-only</Badge> : <Badge tone="amber">draft</Badge>}</h2>
          <p className="text-sm text-muted">{def.sections.length} sections · {def.sections.reduce((a, s) => a + s.fields.length, 0)} fields</p>
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm">
          {(["builder", "preview", "json"] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={cn("rounded-md px-3 py-1.5 capitalize", tab === t ? "bg-white font-medium shadow-sm" : "text-muted")}>{t === "json" ? "JSON" : t}</button>)}
        </div>
      </div>

      {tab === "builder" && (
        <div className="grid gap-0 lg:grid-cols-[220px_1fr]">
          <div className="border-b border-line p-3 lg:border-b-0 lg:border-r">
            <p className="px-2 pb-2 text-xs font-medium uppercase tracking-wider text-muted">Sections</p>
            <ol className="space-y-0.5">
              {def.sections.map((s, i) => (
                <li key={s.id + i} className={cn("group flex items-center rounded-lg px-2 py-1.5 text-sm", i === sIdx ? "bg-slate-100 font-medium" : "hover:bg-slate-50")}>
                  <button className="flex-1 truncate text-left" onClick={() => { setSIdx(i); setFIdx(null); }}>{i + 1}. {s.title}</button>
                  {!readOnly && (
                    <span className="hidden gap-1 text-xs text-muted group-hover:flex">
                      <button aria-label="Move up" onClick={() => i > 0 && update((d) => { [d.sections[i - 1], d.sections[i]] = [d.sections[i], d.sections[i - 1]]; setSIdx(i - 1); })}>↑</button>
                      <button aria-label="Move down" onClick={() => i < def.sections.length - 1 && update((d) => { [d.sections[i + 1], d.sections[i]] = [d.sections[i], d.sections[i + 1]]; setSIdx(i + 1); })}>↓</button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
            {!readOnly && <Button variant="secondary" className="mt-3 w-full" onClick={() => update((d) => { const n = d.sections.length + 1; d.sections.push({ id: `section_${n}_${Date.now() % 1000}`, title: `New section ${n}`, fields: [] }); setSIdx(d.sections.length - 1); setFIdx(null); })}>+ Add section</Button>}
          </div>
          {section && (
            <div className="space-y-5 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Section title" htmlFor="st"><Input id="st" value={section.title} disabled={readOnly} onChange={(e) => update((d) => { d.sections[sIdx].title = e.target.value; })} /></Field>
                <Field label="Section ID" htmlFor="sid" hint="lower_snake_case, unique"><Input id="sid" value={section.id} disabled={readOnly} onChange={(e) => update((d) => { d.sections[sIdx].id = e.target.value; })} /></Field>
                <div className="sm:col-span-2"><Field label="Description" htmlFor="sd"><Input id="sd" value={section.description ?? ""} disabled={readOnly} onChange={(e) => update((d) => { d.sections[sIdx].description = e.target.value || undefined; })} /></Field></div>
                <div className="sm:col-span-2"><ConditionEditor label="Show this section only when" value={section.visibleIf} readOnly={readOnly} fields={allFieldIds(def)} onChange={(c) => update((d) => { d.sections[sIdx].visibleIf = c; })} /></div>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold">Fields</p>
                  {!readOnly && <Button variant="ghost" className="text-red-600" onClick={() => def.sections.length > 1 && update((d) => { d.sections.splice(sIdx, 1); setSIdx(0); setFIdx(null); })}>Delete section</Button>}
                </div>
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {section.fields.map((f, i) => (
                    <li key={f.id + i}>
                      <div className={cn("flex items-center gap-2 px-3 py-2 text-sm", fIdx === i && "bg-brand-50/50")}>
                        <button className="flex flex-1 items-center gap-2 text-left" onClick={() => setFIdx(fIdx === i ? null : i)}>
                          <Badge>{f.type}</Badge>
                          <span className="truncate font-medium">{f.label}</span>
                          <code className="text-xs text-muted">{f.id}</code>
                          {f.required && <span className="text-xs text-red-600">required</span>}
                          {f.mapping && <Badge tone="teal">↦ {f.mapping.source}</Badge>}
                          {(f.visibleIf || f.requiredIf) && <Badge tone="violet">conditional</Badge>}
                        </button>
                        {!readOnly && (
                          <span className="flex gap-2 text-xs text-muted">
                            <button aria-label="Move up" onClick={() => i > 0 && update((d) => { const a = d.sections[sIdx].fields; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setFIdx(i - 1); })}>↑</button>
                            <button aria-label="Move down" onClick={() => i < section.fields.length - 1 && update((d) => { const a = d.sections[sIdx].fields; [a[i + 1], a[i]] = [a[i], a[i + 1]]; setFIdx(i + 1); })}>↓</button>
                            <button className="text-red-600" onClick={() => update((d) => { d.sections[sIdx].fields.splice(i, 1); setFIdx(null); })}>Delete</button>
                          </span>
                        )}
                      </div>
                      {fIdx === i && (
                        <div className="border-t border-line bg-slate-50/60 p-4">
                          <FieldEditor field={f} readOnly={readOnly} profilePaths={profilePaths} documentCategories={documentCategories} fieldIds={allFieldIds(def).filter((x) => x !== f.id)} onChange={(nf) => update((d) => { d.sections[sIdx].fields[i] = nf; })} />
                        </div>
                      )}
                    </li>
                  ))}
                  {section.fields.length === 0 && <li className="px-3 py-4 text-sm text-muted">No fields yet.</li>}
                </ul>
                {!readOnly && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(["text", "number", "date", "select", "radio", "file", "repeater", "declaration", "info"] as FieldType[]).map((t) => (
                      <Button key={t} variant="secondary" onClick={() => update((d) => { d.sections[sIdx].fields.push(newField(t, def)); setFIdx(d.sections[sIdx].fields.length - 1); })}>+ {t}</Button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "preview" && <Preview def={def} />}

      {tab === "json" && (
        <div className="space-y-3 p-5">
          <p className="text-sm text-muted">Advanced: edit the full definition. It is validated on save.</p>
          <Textarea className="min-h-[480px] font-mono text-xs" value={json} disabled={readOnly} onChange={(e) => { setJson(e.target.value); setDirty(true); }} />
          {!readOnly && <Button variant="secondary" onClick={() => { try { setDef(JSON.parse(json)); onMessage({ tone: "green", text: "JSON applied to builder. Save to validate on the server." }); } catch { onMessage({ tone: "red", text: "That is not valid JSON" }); } }}>Apply JSON</Button>}
        </div>
      )}

      {!readOnly && (
        <div className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2"><Button onClick={save}>Save draft</Button>{dirty && <span className="text-xs text-amber-600">Unsaved changes</span>}</div>
          {canPublish && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {publishedDef && <span className="text-xs text-muted">{diffDefinitions(publishedDef, def).fields.length} change(s) vs published</span>}
              <Input className="sm:w-72" placeholder="Change note (required to publish)" value={note} onChange={(e) => setNote(e.target.value)} />
              <Button variant="accent" disabled={note.trim().length < 3} onClick={publish}>Publish v{version.version}</Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function allFieldIds(def: FormDefinition) {
  return def.sections.flatMap((s) => s.fields.map((f) => f.id));
}

function newField(type: FieldType, def: FormDefinition): FieldDefinition {
  const ids = new Set(allFieldIds(def));
  let n = 1;
  while (ids.has(`${type}_${n}`)) n++;
  const base: FieldDefinition = { id: `${type}_${n}`, type, label: `New ${type} field` };
  if (type === "select" || type === "radio") base.options = [{ value: "option_1", label: "Option 1" }, { value: "option_2", label: "Option 2" }];
  if (type === "file") base.document = { category: "other" };
  if (type === "declaration") { base.label = "Declaration"; base.content = "I declare that the information provided is true."; }
  if (type === "info") base.content = "Information for applicants.";
  if (type === "repeater") { base.fields = [{ id: "item_name", type: "text", label: "Name", required: true }]; base.itemLabel = "entry"; base.maxItems = 5; }
  return base;
}

function FieldEditor({ field, readOnly, profilePaths, documentCategories, fieldIds, onChange }: { field: FieldDefinition; readOnly: boolean; profilePaths: Props["profilePaths"]; documentCategories: Props["documentCategories"]; fieldIds: string[]; onChange: (f: FieldDefinition) => void }) {
  const set = (patch: Partial<FieldDefinition>) => onChange({ ...field, ...patch });
  const hasOptions = ["select", "radio", "multiselect"].includes(field.type);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Label" htmlFor="fl"><Input id="fl" value={field.label} disabled={readOnly} onChange={(e) => set({ label: e.target.value })} /></Field>
      <Field label="Field ID" htmlFor="fid" hint="Unique; changing it on a new version drops old answers"><Input id="fid" value={field.id} disabled={readOnly} onChange={(e) => set({ id: e.target.value })} /></Field>
      <Field label="Type" htmlFor="ft"><Select id="ft" value={field.type} disabled={readOnly} onChange={(e) => set({ type: e.target.value as FieldType })}>{FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
      <Field label="Placeholder" htmlFor="fp"><Input id="fp" value={field.placeholder ?? ""} disabled={readOnly} onChange={(e) => set({ placeholder: e.target.value || undefined })} /></Field>
      <div className="sm:col-span-2"><Field label="Description / help text" htmlFor="fd"><Input id="fd" value={field.description ?? ""} disabled={readOnly} onChange={(e) => set({ description: e.target.value || undefined })} /></Field></div>
      {(field.type === "info" || field.type === "declaration") && <div className="sm:col-span-2"><Field label="Text" htmlFor="fc"><Textarea id="fc" value={field.content ?? ""} disabled={readOnly} onChange={(e) => set({ content: e.target.value })} /></Field></div>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!field.required} disabled={readOnly} onChange={(e) => set({ required: e.target.checked || undefined })} /> Required</label>
      <div />
      {hasOptions && (
        <div className="sm:col-span-2">
          <Field label="Options (one per line: value|Label)" htmlFor="fo" hint="Values are what is stored; labels are what students see.">
            <Textarea id="fo" className="font-mono text-xs" disabled={readOnly} defaultValue={(field.options ?? []).map((o) => `${o.value}|${o.label}`).join("\n")} onBlur={(e) => set({ options: e.target.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [v, ...rest] = l.split("|"); return { value: v.trim(), label: (rest.join("|") || v).trim() }; }) })} />
          </Field>
        </div>
      )}
      {field.type === "file" && (
        <Field label="Document category" htmlFor="fdc"><Select id="fdc" value={field.document?.category ?? "other"} disabled={readOnly} onChange={(e) => set({ document: { ...field.document, category: e.target.value } })}>{documentCategories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
      )}
      {!["info", "declaration", "consent", "checkbox", "file"].includes(field.type) && (
        <Field label={field.type === "repeater" ? "Map rows from profile list" : "Auto-fill from profile"} htmlFor="fm">
          <Select id="fm" value={field.mapping?.source ?? ""} disabled={readOnly} onChange={(e) => set({ mapping: e.target.value ? { source: e.target.value, transforms: field.mapping?.transforms } : undefined })}>
            <option value="">No mapping (student types it)</option>
            {profilePaths.filter((p) => (field.type === "repeater") === (p.type === "list")).map((p) => <option key={p.path} value={p.path}>{p.label} — {p.path}</option>)}
            {field.mapping && !profilePaths.some((p) => p.path === field.mapping!.source) && <option value={field.mapping.source}>{field.mapping.source}</option>}
          </Select>
        </Field>
      )}
      {field.mapping && field.type !== "repeater" && (
        <JsonField label="Transforms (JSON array)" hint='e.g. [{"kind":"uppercase"}] or [{"kind":"map_values","map":{"male":"M"}}]' value={field.mapping.transforms ?? []} readOnly={readOnly} onChange={(v) => set({ mapping: { ...field.mapping!, transforms: (v as never[]).length ? (v as never) : undefined } })} />
      )}
      <JsonField label="Validation rules (JSON)" hint='e.g. {"min":0,"max":100} or {"pattern":"[0-9]{6}"}' value={field.validation ?? {}} readOnly={readOnly} onChange={(v) => set({ validation: Object.keys(v as object).length ? (v as never) : undefined })} />
      <div className="sm:col-span-2"><ConditionEditor label="Show only when" value={field.visibleIf} readOnly={readOnly} fields={fieldIds} onChange={(c) => set({ visibleIf: c })} /></div>
      <div className="sm:col-span-2"><ConditionEditor label="Required only when" value={field.requiredIf} readOnly={readOnly} fields={fieldIds} onChange={(c) => set({ requiredIf: c })} /></div>
      {field.type === "repeater" && <div className="sm:col-span-2"><JsonField label="Row fields (JSON array of field definitions)" value={field.fields ?? []} readOnly={readOnly} rows={8} onChange={(v) => set({ fields: v as FieldDefinition[] })} /></div>}
    </div>
  );
}

function JsonField({ label, hint, value, readOnly, onChange, rows = 3 }: { label: string; hint?: string; value: unknown; readOnly: boolean; onChange: (v: unknown) => void; rows?: number }) {
  const [text, setText] = useState(JSON.stringify(value));
  const [err, setErr] = useState<string | undefined>();
  return (
    <Field label={label} hint={hint} error={err} htmlFor={label}>
      <Textarea id={label} rows={rows} className="min-h-0 font-mono text-xs" value={text} disabled={readOnly} onChange={(e) => setText(e.target.value)} onBlur={() => { try { onChange(JSON.parse(text || "null") ?? {}); setErr(undefined); } catch { setErr("Invalid JSON"); } }} />
    </Field>
  );
}

const OPS = ["eq", "neq", "in", "notIn", "gt", "gte", "lt", "lte", "truthy", "falsy", "contains"] as const;

function ConditionEditor({ label, value, readOnly, fields, onChange }: { label: string; value?: Condition; readOnly: boolean; fields: string[]; onChange: (c?: Condition) => void }) {
  const simple = value && "field" in value ? value : null;
  const complex = value && !simple;
  if (complex) return <JsonField label={`${label} (advanced)`} value={value} readOnly={readOnly} onChange={(v) => onChange(v && Object.keys(v as object).length ? (v as Condition) : undefined)} />;
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Select className="w-48" value={simple?.field ?? ""} disabled={readOnly} onChange={(e) => onChange(e.target.value ? { field: e.target.value, op: simple?.op ?? "eq", value: simple?.value } : undefined)} aria-label="Condition field">
          <option value="">Always</option>
          {fields.map((f) => <option key={f}>{f}</option>)}
        </Select>
        {simple && (
          <>
            <Select className="w-28" value={simple.op} disabled={readOnly} onChange={(e) => onChange({ ...simple, op: e.target.value as (typeof OPS)[number] })} aria-label="Operator">{OPS.map((o) => <option key={o}>{o}</option>)}</Select>
            {!["truthy", "falsy"].includes(simple.op) && (
              <Input className="w-56" disabled={readOnly} aria-label="Value" placeholder={["in", "notIn"].includes(simple.op) ? "a, b, c" : "value"} defaultValue={Array.isArray(simple.value) ? simple.value.join(", ") : String(simple.value ?? "")} onBlur={(e) => onChange({ ...simple, value: ["in", "notIn"].includes(simple.op) ? e.target.value.split(",").map((s) => s.trim()).filter(Boolean) : ["gt", "gte", "lt", "lte"].includes(simple.op) ? Number(e.target.value) : e.target.value })} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Preview({ def }: { def: FormDefinition }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [prov, setProv] = useState<Provenance>({});
  const [sIdx, setSIdx] = useState(0);
  const progress = computeProgress(def, answers, { documents: [] });
  const visible = def.sections.filter((s: SectionDefinition) => progress.sections.find((p) => p.id === s.id)?.visible);
  const section = visible[Math.min(sIdx, visible.length - 1)];
  return (
    <div className="grid gap-0 lg:grid-cols-[220px_1fr]">
      <div className="space-y-3 border-b border-line p-4 lg:border-b-0 lg:border-r">
        <p className="text-xs font-medium uppercase tracking-wider text-muted">Student preview · {progress.percent}%</p>
        <ol className="space-y-0.5 text-sm">{visible.map((s, i) => <li key={s.id}><button className={cn("w-full rounded px-2 py-1 text-left", i === sIdx ? "bg-slate-100 font-medium" : "text-muted")} onClick={() => setSIdx(i)}>{progress.sections.find((p) => p.id === s.id)?.complete ? "✓ " : ""}{s.title}</button></li>)}</ol>
        <Button variant="secondary" className="w-full" onClick={() => { const r = syncWithProfile(def, {}, {}, { profile: SAMPLE_PROFILE, documents: [] }); setAnswers(r.answers); setProv(r.provenance); }}>Test mapping with sample profile</Button>
        <Button variant="ghost" className="w-full" onClick={() => { setAnswers({}); setProv({}); }}>Reset</Button>
        <p className="text-xs text-muted">{progress.errors.length} validation message(s)</p>
      </div>
      <div className="p-5">
        {section ? (
          <>
            <h3 className="mb-4 text-lg font-semibold">{section.title}</h3>
            <FormSection section={section} answers={answers} provenance={prov} documents={[]} errors={progress.errors} showErrors onChange={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))} />
          </>
        ) : <p className="text-sm text-muted">No visible sections.</p>}
      </div>
    </div>
  );
}
