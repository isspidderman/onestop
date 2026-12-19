"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StatusBadge } from "@/components/applications/StatusBadge";
import { Alert, Badge, Button, ButtonLink, Card, Progress } from "@/components/ui";
import { cn } from "@/lib/cn";
import { api, ApiError } from "@/lib/client";
import { computeProgress, markStudentEdits, type Answers, type AnswerValue, type DocumentRef, type FormDefinition, type Provenance } from "@/lib/form-engine";
import { FormSection } from "./FormRenderer";

export interface WorkspaceProps {
  applicationId: string;
  reference: string;
  status: string;
  universityName: string;
  programmeName: string;
  deadline: string | null;
  formVersion: number;
  admissionCycle: string;
  upgradeAvailable: { version: number } | null;
  editable: boolean;
  definition: FormDefinition;
  answers: Answers;
  provenance: Provenance;
  revision: number;
  documents: DocumentRef[];
  paymentStatus: string | null;
}

type SaveState = "saved" | "dirty" | "saving" | "error" | "conflict";

export function Workspace(props: WorkspaceProps) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(props.answers);
  const [provenance, setProvenance] = useState<Provenance>(props.provenance);
  const [docs, setDocs] = useState<DocumentRef[]>(props.documents);
  const [status, setStatus] = useState(props.status);
  const [save, setSave] = useState<SaveState>("saved");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const revision = useRef(props.revision);
  const lastSaved = useRef<Answers>(props.answers);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const pending = useRef(false);

  const progress = useMemo(() => computeProgress(props.definition, answers, { documents: docs }), [props.definition, answers, docs]);
  const visibleSections = progress.sections.filter((s) => s.visible);
  const [current, setCurrent] = useState(() => visibleSections.find((s) => !s.complete)?.id ?? visibleSections[0]?.id);
  const section = props.definition.sections.find((s) => s.id === current) ?? props.definition.sections[0];
  const idx = visibleSections.findIndex((s) => s.id === section.id);

  const doSave = useCallback(async () => {
    if (inFlight.current) {
      pending.current = true;
      return;
    }
    inFlight.current = true;
    setSave("saving");
    const snapshot = answersRef.current;
    try {
      const r = await api<{ revision: number; provenance: Provenance; status: string }>(`/api/applications/${props.applicationId}/answers`, {
        method: "PUT",
        body: { answers: snapshot, revision: revision.current },
      });
      revision.current = r.revision;
      lastSaved.current = snapshot;
      setProvenance((p) => ({ ...p, ...r.provenance }));
      setStatus(r.status);
      setSave(answersRef.current === snapshot ? "saved" : "dirty");
      setSaveMsg(null);
    } catch (e) {
      const ex = e as ApiError;
      if (ex.status === 409) {
        setSave("conflict");
        setSaveMsg(ex.message);
      } else {
        setSave("error");
        setSaveMsg(ex.message);
      }
    } finally {
      inFlight.current = false;
      if (pending.current) {
        pending.current = false;
        void doSave();
      }
    }
  }, [props.applicationId]);

  const answersRef = useRef(answers);
  answersRef.current = answers;

  useEffect(() => {
    if (!props.editable || answers === lastSaved.current || save === "conflict") return;
    setSave("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void doSave(), 900);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (save === "dirty" || save === "saving") e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [save]);

  const onChange = (fieldId: string, value: AnswerValue) => {
    setAnswers((prev) => {
      const next = { ...prev, [fieldId]: value };
      setProvenance((p) => markStudentEdits(prev, next, p));
      return next;
    });
  };

  async function resync() {
    await flush();
    try {
      await api(`/api/applications/${props.applicationId}/resync`, { body: {} });
      router.refresh();
      window.location.reload();
    } catch (e) {
      setSaveMsg((e as Error).message);
    }
  }
  async function upgrade() {
    await flush();
    try {
      const r = await api<{ result: { dropped: { fieldId: string }[] } }>(`/api/applications/${props.applicationId}/upgrade`, { body: {} });
      alertMsg(r.result.dropped.length ? `Moved to the new version. ${r.result.dropped.length} answer(s) no longer apply and were removed.` : "Moved to the latest form version.");
      window.location.reload();
    } catch (e) {
      setSaveMsg((e as Error).message);
    }
  }
  function alertMsg(m: string) {
    setSaveMsg(m);
  }
  async function flush() {
    if (timer.current) clearTimeout(timer.current);
    if (answersRef.current !== lastSaved.current) await doSave();
  }
  async function goReview() {
    await flush();
    if (progress.errors.length) {
      setShowErrors(true);
      const first = visibleSections.find((s) => s.errorCount > 0);
      if (first) setCurrent(first.id);
      return;
    }
    router.push(`/dashboard/applications/${props.applicationId}/review`);
  }

  const autoCount = Object.values(provenance).filter((p) => p.status === "auto").length;
  const needCount = Object.values(provenance).filter((p) => (p.status === "missing" || p.status === "uncertain") && true).length;
  const conflictCount = Object.values(provenance).filter((p) => p.status === "conflict").length;

  return (
    <div>
      {/* Header: always shows which university, programme, progress and next step */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link href="/dashboard/applications" className="text-sm text-muted hover:text-ink">← Applications</Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{props.universityName}</h1>
          <p className="text-muted">{props.programmeName}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            <StatusBadge status={status} />
            <span className="font-mono">{props.reference}</span>
            <span>· Form v{props.formVersion} ({props.admissionCycle})</span>
            {props.deadline && <span>· Deadline {new Date(props.deadline).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>}
            <span>· OneStop fee: {props.paymentStatus === "paid" ? "Paid" : "Not paid"}</span>
          </div>
        </div>
        <Card className="w-full p-4 lg:w-80">
          <div className="flex items-center justify-between text-sm"><span className="font-medium">{progress.percent}% complete</span><SaveIndicator state={save} /></div>
          <Progress value={progress.percent} className="mt-2" />
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge tone="teal">{autoCount} auto-filled</Badge>
            {needCount > 0 && <Badge tone="amber">{needCount} need input</Badge>}
            {conflictCount > 0 && <Badge tone="red">{conflictCount} differ from profile</Badge>}
            {progress.missingDocuments.length > 0 && <Badge tone="amber">{progress.missingDocuments.length} document(s) missing</Badge>}
          </div>
        </Card>
      </div>

      {saveMsg && <div className="mb-4"><Alert tone={save === "conflict" || save === "error" ? "red" : "blue"}>{saveMsg} {save === "conflict" && <button className="underline" onClick={() => window.location.reload()}>Reload</button>}</Alert></div>}
      {props.upgradeAvailable && props.editable && (
        <div className="mb-4">
          <Alert tone="amber" title={`${props.universityName} has updated its form (v${props.upgradeAvailable.version})`}>
            Your draft uses v{props.formVersion}. <button className="font-medium underline" onClick={upgrade}>Move my answers to the new version</button>
          </Alert>
        </div>
      )}
      {!props.editable && (
        <div className="mb-4">
          <Alert tone="blue" title="This application is finalised">
            Your answers are locked and a snapshot was saved. <Link href={`/dashboard/applications/${props.applicationId}/review`} className="underline">View review copy</Link>
          </Alert>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Form sections" className="lg:sticky lg:top-6 lg:self-start">
          <ol className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-0.5 lg:pb-0">
            {visibleSections.map((s, i) => (
              <li key={s.id} className="shrink-0">
                <button onClick={() => setCurrent(s.id)} className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm", s.id === section.id ? "bg-white font-medium shadow-sm ring-1 ring-line" : "text-muted hover:bg-white/70")}>
                  <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs", s.complete ? "bg-emerald-500 text-white" : s.id === section.id ? "bg-navy-900 text-white" : "bg-slate-200 text-slate-600")}>{s.complete ? "✓" : i + 1}</span>
                  <span className="truncate">{s.title}</span>
                  {!s.complete && s.requiredTotal > 0 && <span className="ml-auto text-xs text-muted">{s.requiredDone}/{s.requiredTotal}</span>}
                </button>
              </li>
            ))}
          </ol>
          {props.editable && (
            <div className="mt-4 hidden space-y-2 lg:block">
              <Button variant="secondary" className="w-full" onClick={resync}>Refresh from my profile</Button>
              <p className="px-1 text-xs text-muted">Pulls in profile changes. Your own edits are never overwritten.</p>
            </div>
          )}
        </nav>

        <Card className="p-5 sm:p-8">
          <p className="text-xs font-medium uppercase tracking-wider text-brand-700">Section {idx + 1} of {visibleSections.length}</p>
          <h2 className="mt-1 text-xl font-semibold">{section.title}</h2>
          {section.description && <p className="mt-1 text-sm text-muted">{section.description}</p>}
          <div className="mt-6">
            <FormSection
              section={section}
              answers={answers}
              provenance={provenance}
              documents={docs}
              errors={progress.errors}
              showErrors={showErrors}
              readOnly={!props.editable}
              onChange={onChange}
              onDocumentUploaded={(d) => setDocs((x) => [d, ...x])}
            />
          </div>
          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-between">
            <Button variant="ghost" disabled={idx <= 0} onClick={() => setCurrent(visibleSections[idx - 1]?.id)}>← Previous</Button>
            <div className="flex gap-2">
              {props.editable && <Button variant="secondary" onClick={() => void flush()} disabled={save === "saved"}>Save draft</Button>}
              {idx < visibleSections.length - 1 ? (
                <Button onClick={() => { void flush(); setCurrent(visibleSections[idx + 1]?.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Next section →</Button>
              ) : props.editable ? (
                <Button variant="accent" onClick={goReview}>Review application →</Button>
              ) : (
                <ButtonLink href={`/dashboard/applications/${props.applicationId}/review`}>View review copy</ButtonLink>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const m: Record<SaveState, [string, string]> = {
    saved: ["Saved", "text-emerald-600"],
    dirty: ["Unsaved changes", "text-amber-600"],
    saving: ["Saving…", "text-muted"],
    error: ["Save failed", "text-red-600"],
    conflict: ["Changed elsewhere", "text-red-600"],
  };
  return <span className={cn("text-xs", m[state][1])} aria-live="polite">{m[state][0]}</span>;
}
