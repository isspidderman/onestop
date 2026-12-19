import { desc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormStudio } from "@/components/admin/FormStudio";
import { PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { applicationForms, applications, auditLogs, formVersions, universities, users } from "@/lib/db/schema";
import type { FormDefinition } from "@/lib/form-engine";
import { PROFILE_CATALOG } from "@/lib/form-engine/profile-catalog";
import { DOCUMENT_CATEGORIES } from "@/lib/storage/files";

export default async function StudioPage({ params }: { params: Promise<{ formId: string }> }) {
  const s = await adminPage("forms.edit");
  const { formId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(formId)) notFound();
  const [form] = await db.select({ f: applicationForms, uni: universities.name }).from(applicationForms).innerJoin(universities, eq(universities.id, applicationForms.universityId)).where(eq(applicationForms.id, formId));
  if (!form) notFound();
  const versions = await db.select().from(formVersions).where(eq(formVersions.formId, formId)).orderBy(desc(formVersions.version));
  const adminIds = [...new Set(versions.flatMap((v) => [v.publishedBy, v.createdBy]).filter(Boolean) as string[])];
  const admins = adminIds.length ? await db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, adminIds)) : [];
  const appCounts = versions.length ? await db.select({ v: applications.formVersionId }).from(applications).where(inArray(applications.formVersionId, versions.map((v) => v.id))) : [];
  const history = versions.length ? await db.select().from(auditLogs).where(inArray(auditLogs.entityId, [formId, ...versions.map((v) => v.id)])).orderBy(desc(auditLogs.createdAt)).limit(30) : [];
  return (
    <>
      <Link href="/admin/forms" className="text-sm text-muted hover:text-ink">← Form studio</Link>
      <div className="mt-2"><PageHeader title={form.uni} description={`${form.f.name} · form ID ${form.f.id}`} /></div>
      <FormStudio
        formId={formId}
        canPublish={s.permissions.has("forms.publish")}
        versions={versions.map((v) => ({
          id: v.id,
          version: v.version,
          status: v.status,
          admissionCycle: v.admissionCycle,
          publishedAt: v.publishedAt?.toISOString() ?? null,
          updatedAt: v.updatedAt.toISOString(),
          publishedBy: admins.find((a) => a.id === v.publishedBy)?.email ?? null,
          changeNote: v.changeNote,
          definition: v.definition as FormDefinition,
          applications: appCounts.filter((a) => a.v === v.id).length,
        }))}
        history={history.map((h) => ({ id: h.id, action: h.action, at: h.createdAt.toISOString(), actor: admins.find((a) => a.id === h.actorUserId)?.email ?? h.actorUserId ?? "system" }))}
        profilePaths={PROFILE_CATALOG.map((p) => ({ path: p.path, label: p.label, type: p.type }))}
        documentCategories={DOCUMENT_CATEGORIES}
      />
    </>
  );
}
