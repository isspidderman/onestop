import "server-only";
import { and, desc, eq, max } from "drizzle-orm";
import { db } from "../db";
import { applicationForms, fieldMappings, formFields, formVersions } from "../db/schema";
import { validateDefinition, type FormDefinition } from "../form-engine";
import { hashDefinition } from "../form-engine/hash";
import { HttpError, notFound } from "../http";
import { audit } from "../security/audit";

export async function createForm(adminId: string, input: { universityId: string; name: string; programmeIds: string[]; admissionCycle: string; definition?: FormDefinition }) {
  const definition: FormDefinition = input.definition ?? {
    schemaVersion: 1,
    title: input.name,
    sections: [{ id: "personal", title: "Personal details", fields: [{ id: "full_name", type: "text", label: "Full name", required: true, mapping: { source: "personal.full_name" } }] }],
  };
  const v = validateDefinition(definition);
  if (!v.ok) throw new HttpError(422, "Form definition is invalid", v.issues);
  return db.transaction(async (tx) => {
    const [form] = await tx.insert(applicationForms).values({ universityId: input.universityId, name: input.name, programmeIds: input.programmeIds }).returning();
    const [ver] = await tx
      .insert(formVersions)
      .values({ formId: form.id, version: 1, status: "draft", admissionCycle: input.admissionCycle, definition: v.definition, definitionHash: hashDefinition(v.definition), createdBy: adminId, changeNote: "Initial version" })
      .returning();
    await audit({ actorUserId: adminId, action: "form.create", entityType: "form", entityId: form.id }, tx);
    return { form, version: ver };
  });
}

/** Save a draft version. Published/archived versions are immutable (also enforced by a DB trigger). */
export async function saveDraft(adminId: string, versionId: string, definition: unknown, changeNote?: string) {
  const v = validateDefinition(definition);
  const [ver] = await db.select().from(formVersions).where(eq(formVersions.id, versionId));
  if (!ver) throw notFound("Form version not found");
  if (ver.status !== "draft") throw new HttpError(409, "Only draft versions can be edited. Create a new draft from this version.");
  if (!v.ok) return { ok: false as const, issues: v.issues };
  await db
    .update(formVersions)
    .set({ definition: v.definition, definitionHash: hashDefinition(v.definition), changeNote: changeNote ?? ver.changeNote, updatedAt: new Date() })
    .where(and(eq(formVersions.id, versionId), eq(formVersions.status, "draft")));
  await audit({ actorUserId: adminId, action: "form.save_draft", entityType: "form_version", entityId: versionId });
  return { ok: true as const };
}

export async function newDraftFrom(adminId: string, versionId: string) {
  const [src] = await db.select().from(formVersions).where(eq(formVersions.id, versionId));
  if (!src) throw notFound("Form version not found");
  const existingDraft = await db.select({ id: formVersions.id }).from(formVersions).where(and(eq(formVersions.formId, src.formId), eq(formVersions.status, "draft")));
  if (existingDraft.length) throw new HttpError(409, "This form already has a draft. Edit or delete it first.", { versionId: existingDraft[0].id });
  return db.transaction(async (tx) => {
    const [{ m }] = await tx.select({ m: max(formVersions.version) }).from(formVersions).where(eq(formVersions.formId, src.formId));
    const [ver] = await tx
      .insert(formVersions)
      .values({ formId: src.formId, version: (m ?? 0) + 1, status: "draft", admissionCycle: src.admissionCycle, definition: src.definition, definitionHash: src.definitionHash, createdBy: adminId, changeNote: `Based on v${src.version}` })
      .returning();
    await audit({ actorUserId: adminId, action: "form.new_draft", entityType: "form_version", entityId: ver.id, metadata: { from: versionId } }, tx);
    return ver;
  });
}

/**
 * Publish a draft: re-validate, archive the previous published version, and
 * index fields + mappings. Existing applications keep the version they started on.
 */
export async function publishVersion(adminId: string, versionId: string, input: { admissionCycle?: string; changeNote: string }) {
  return db.transaction(async (tx) => {
    const [ver] = await tx.select().from(formVersions).where(eq(formVersions.id, versionId)).for("update");
    if (!ver) throw notFound("Form version not found");
    if (ver.status !== "draft") throw new HttpError(409, "Only drafts can be published");
    const v = validateDefinition(ver.definition);
    if (!v.ok) throw new HttpError(422, "Fix the form's errors before publishing", v.issues);
    const [prev] = await tx.select().from(formVersions).where(and(eq(formVersions.formId, ver.formId), eq(formVersions.status, "published"))).for("update");
    if (prev) await tx.update(formVersions).set({ status: "archived", archivedAt: new Date(), updatedAt: new Date() }).where(eq(formVersions.id, prev.id));
    const [published] = await tx
      .update(formVersions)
      .set({ status: "published", publishedAt: new Date(), publishedBy: adminId, admissionCycle: input.admissionCycle ?? ver.admissionCycle, changeNote: input.changeNote, updatedAt: new Date() })
      .where(eq(formVersions.id, versionId))
      .returning();
    let pos = 0;
    for (const s of v.definition.sections) {
      for (const f of s.fields) {
        await tx.insert(formFields).values({ formVersionId: versionId, sectionId: s.id, fieldId: f.id, type: f.type, label: f.label, required: !!f.required, documentCategory: f.document?.category ?? null, position: pos++ });
        if (f.mapping) await tx.insert(fieldMappings).values({ formVersionId: versionId, fieldId: f.id, profilePath: f.mapping.source, transforms: f.mapping.transforms ?? [] });
      }
    }
    await audit({ actorUserId: adminId, action: "form.publish", entityType: "form_version", entityId: versionId, metadata: { version: ver.version, archived: prev?.id ?? null, changeNote: input.changeNote } }, tx);
    return published;
  });
}

export async function archiveVersion(adminId: string, versionId: string) {
  const [ver] = await db.select().from(formVersions).where(eq(formVersions.id, versionId));
  if (!ver) throw notFound("Form version not found");
  if (ver.status === "archived") return ver;
  await db.update(formVersions).set({ status: "archived", archivedAt: new Date() }).where(eq(formVersions.id, versionId));
  await audit({ actorUserId: adminId, action: "form.archive", entityType: "form_version", entityId: versionId });
  return ver;
}

export async function deleteDraft(adminId: string, versionId: string) {
  const del = await db.delete(formVersions).where(and(eq(formVersions.id, versionId), eq(formVersions.status, "draft"))).returning({ id: formVersions.id });
  if (!del.length) throw new HttpError(409, "Only drafts can be deleted");
  await audit({ actorUserId: adminId, action: "form.delete_draft", entityType: "form_version", entityId: versionId });
}

export async function formVersionsList(formId: string) {
  return db.select().from(formVersions).where(eq(formVersions.formId, formId)).orderBy(desc(formVersions.version));
}
