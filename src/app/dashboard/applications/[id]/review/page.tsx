import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FinalizeButton } from "@/components/applications/FinalizeButton";
import { PrintButton } from "@/components/applications/PrintButton";
import { StatusBadge } from "@/components/applications/StatusBadge";
import { Alert, Badge, Card, fmtDateTime } from "@/components/ui";
import { loadWorkspace } from "@/lib/applications/service";
import { EDITABLE, type AppStatus } from "@/lib/applications/status";
import { studentPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { applicationSnapshots } from "@/lib/db/schema";
import { isFieldVisible, isSectionVisible, type AnswerValue, type FieldDefinition, type RowValue } from "@/lib/form-engine";
import { HttpError } from "@/lib/http";

function show(f: FieldDefinition, v: AnswerValue, docName: (id: string) => string): string {
  if (v === undefined || v === null || v === "") return "—";
  if (f.type === "file") return docName(String(v));
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return (v as string[]).map((x) => f.options?.find((o) => o.value === x)?.label ?? x).join(", ");
  if (f.options) return f.options.find((o) => o.value === v)?.label ?? String(v);
  return String(v);
}

export default async function Review({ params }: { params: Promise<{ id: string }> }) {
  const s = await studentPage();
  const { id } = await params;
  let w;
  try {
    w = await loadWorkspace(s.user.id, id);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }
  const [snap] = await db.select().from(applicationSnapshots).where(eq(applicationSnapshots.applicationId, id)).limit(1);
  const answers = (snap?.answers ?? w.answers) as Record<string, AnswerValue>;
  const editable = EDITABLE.includes(w.application.status as AppStatus);
  const docName = (did: string) => w.documents.find((d) => d.id === did)?.name ?? (snap?.documents as { id: string; name: string }[] | undefined)?.find((d) => d.id === did)?.name ?? "Document";

  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-4 flex items-center justify-between">
        <Link href={`/dashboard/applications/${id}`} className="text-sm text-muted hover:text-ink">← Back to workspace</Link>
        <PrintButton />
      </div>
      <Card className="p-6 sm:p-10">
        <div className="flex flex-col gap-2 border-b border-line pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-brand-700">{snap ? "Application preparation record" : "Review copy (draft)"}</p>
            <h1 className="mt-1 text-2xl font-semibold">{w.university.name}</h1>
            <p className="text-muted">{w.programme.name} · Admission cycle {w.version.admissionCycle}</p>
          </div>
          <div className="text-sm sm:text-right">
            <p className="font-mono">{w.application.reference}</p>
            <StatusBadge status={w.application.status} />
            <p className="mt-1 text-xs text-muted">Form v{w.version.version}{snap ? ` · finalised ${fmtDateTime(snap.createdAt)}` : ""}</p>
          </div>
        </div>
        <Alert tone="amber">
          This is a OneStop record, <strong>not an official submission</strong>. {w.university.partnershipStatus === "partner" ? "" : "Submit on the university's official portal after paying the OneStop fee."}
        </Alert>
        {w.definition.sections.filter((sec) => isSectionVisible(sec, answers)).map((sec) => (
          <section key={sec.id} className="mt-8 break-inside-avoid">
            <h2 className="border-b border-line pb-2 font-semibold">{sec.title}</h2>
            <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {sec.fields.filter((f) => f.type !== "info" && isFieldVisible(f, answers)).map((f) =>
                f.type === "repeater" ? (
                  <div key={f.id} className="sm:col-span-2">
                    <dt className="text-xs text-muted">{f.label}</dt>
                    <dd className="mt-1 overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead><tr>{f.fields?.map((c) => <th key={c.id} className="border-b border-line py-1 pr-3 text-left text-xs font-medium text-muted">{c.label}</th>)}</tr></thead>
                        <tbody>{((answers[f.id] as RowValue[]) ?? []).map((row, i) => <tr key={i}>{f.fields?.map((c) => <td key={c.id} className="py-1 pr-3">{show(c, row[c.id], docName)}</td>)}</tr>)}</tbody>
                      </table>
                    </dd>
                  </div>
                ) : (
                  <div key={f.id} className={f.type === "textarea" || f.type === "declaration" ? "sm:col-span-2" : ""}>
                    <dt className="flex items-center gap-2 text-xs text-muted">{f.label}{w.provenance[f.id]?.status === "auto" && <Badge tone="teal" className="no-print">From profile</Badge>}</dt>
                    <dd className="mt-0.5 whitespace-pre-line text-sm">{f.type === "declaration" ? (answers[f.id] === true ? `Accepted: ${f.content}` : "Not accepted") : show(f, answers[f.id], docName)}</dd>
                  </div>
                ),
              )}
            </dl>
          </section>
        ))}
        {snap && <p className="mt-10 border-t border-line pt-4 font-mono text-[11px] text-muted">Integrity hash: {snap.contentHash}</p>}
      </Card>
      {editable && (
        <div className="no-print mt-6">
          <FinalizeButton applicationId={id} ready={w.progress.errors.length === 0} errorCount={w.progress.errors.length} />
        </div>
      )}
    </div>
  );
}
