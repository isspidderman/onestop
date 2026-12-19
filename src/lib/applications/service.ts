import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, type DBOrTx } from "../db";
import {
  applicationEvents,
  applicationForms,
  applications,
  applicationSnapshots,
  documentPermissions,
  documents,
  formResponses,
  formVersions,
  payments,
  programmes,
  submissionRecords,
  universities,
} from "../db/schema";
import {
  computeProgress,
  markStudentEdits,
  migrateAnswers,
  pruneHidden,
  sanitizeAnswers,
  syncWithProfile,
  type Answers,
  type FormDefinition,
  type Provenance,
} from "../form-engine";
import { hashDefinition } from "../form-engine/hash";
import { HttpError, notFound } from "../http";
import { buildProfile, vaultDocuments } from "../profile/service";
import { sha256 } from "../security/crypto";
import { audit } from "../security/audit";
import { notify } from "../notifications/service";
import { canTransition, EDITABLE, type AppStatus, type Evidence } from "./status";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newReference(cycle: string) {
  const bytes = randomBytes(8);
  let s = "";
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `OS-${cycle.slice(-2)}-${s}`;
}

/** Find the currently published form version that serves a programme. */
export async function publishedFormForProgramme(programmeId: string, tx: DBOrTx = db) {
  const [prog] = await tx.select().from(programmes).where(eq(programmes.id, programmeId));
  if (!prog) return null;
  const forms = await tx.select().from(applicationForms).where(eq(applicationForms.universityId, prog.universityId));
  const form =
    forms.find((f) => f.programmeIds.includes(programmeId)) ?? forms.find((f) => f.programmeIds.length === 0);
  if (!form) return { programme: prog, form: null, version: null };
  const [version] = await tx
    .select()
    .from(formVersions)
    .where(and(eq(formVersions.formId, form.id), eq(formVersions.status, "published")));
  return { programme: prog, form, version: version ?? null };
}

export async function recordEvent(
  tx: DBOrTx,
  e: { applicationId: string; from: AppStatus | null; to: AppStatus; evidence: Evidence; actorUserId?: string | null; note?: string; evidenceDocumentId?: string },
) {
  await tx.insert(applicationEvents).values({
    applicationId: e.applicationId,
    fromStatus: e.from,
    toStatus: e.to,
    evidence: e.evidence,
    actorUserId: e.actorUserId ?? null,
    note: e.note,
    evidenceDocumentId: e.evidenceDocumentId,
  });
}

/** Change status through the state machine, with a row lock to avoid races. */
export async function transition(
  tx: DBOrTx,
  appId: string,
  to: AppStatus,
  evidence: Evidence,
  meta: { actorUserId?: string | null; note?: string; evidenceDocumentId?: string } = {},
) {
  const [app] = await tx.select().from(applications).where(eq(applications.id, appId)).for("update");
  if (!app) throw notFound("Application not found");
  if (app.status === to) return app;
  const check = canTransition(app.status as AppStatus, to, evidence);
  if (!check.ok) throw new HttpError(409, check.reason!);
  const [updated] = await tx
    .update(applications)
    .set({ status: to, updatedAt: new Date(), withdrawnAt: to === "withdrawn" ? new Date() : app.withdrawnAt })
    .where(eq(applications.id, appId))
    .returning();
  await recordEvent(tx, { applicationId: appId, from: app.status as AppStatus, to, evidence, ...meta });
  return updated;
}

/** Load an application only if it belongs to this user (IDOR protection). */
export async function getOwnedApplication(userId: string, appId: string, tx: DBOrTx = db) {
  if (!/^[0-9a-f-]{36}$/i.test(appId)) throw notFound("Application not found");
  const [app] = await tx.select().from(applications).where(and(eq(applications.id, appId), eq(applications.userId, userId)));
  if (!app) throw notFound("Application not found");
  return app;
}

export async function createApplication(userId: string, programmeId: string) {
  return db.transaction(async (tx) => {
    const found = await publishedFormForProgramme(programmeId, tx);
    if (!found) throw notFound("Programme not found");
    const { programme, version } = found;
    if (!programme.active) throw new HttpError(409, "This programme is not accepting applications");
    if (!version) throw new HttpError(409, "OneStop does not have an application form for this programme yet");
    if (programme.deadline && programme.deadline < new Date().toISOString().slice(0, 10)) {
      throw new HttpError(409, "The application deadline for this programme has passed");
    }
    const existing = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(and(eq(applications.userId, userId), eq(applications.programmeId, programmeId), ne(applications.status, "withdrawn")));
    if (existing.length) throw new HttpError(409, "You already have an application for this programme", { applicationId: existing[0].id });

    const def = version.definition as FormDefinition;
    const profile = await buildProfile(userId, tx);
    const docs = await vaultDocuments(userId, tx);
    const mapped = syncWithProfile(def, {}, {}, { profile, documents: docs });
    const progress = computeProgress(def, mapped.answers, { documents: docs });

    const [app] = await tx
      .insert(applications)
      .values({
        reference: newReference(programme.admissionCycle),
        userId,
        universityId: programme.universityId,
        programmeId,
        formVersionId: version.id,
        status: "draft",
        completionPercent: progress.percent,
      })
      .returning();
    await tx.insert(formResponses).values({ applicationId: app.id, answers: mapped.answers, provenance: mapped.provenance });
    await recordEvent(tx, { applicationId: app.id, from: null, to: "draft", evidence: "system", actorUserId: userId, note: "Added to application basket" });
    return { application: app, mapping: mapped.summary };
  });
}

export async function loadWorkspace(userId: string, appId: string) {
  const app = await getOwnedApplication(userId, appId);
  const [version] = await db.select().from(formVersions).where(eq(formVersions.id, app.formVersionId));
  const [resp] = await db.select().from(formResponses).where(eq(formResponses.applicationId, app.id));
  const [programme] = await db.select().from(programmes).where(eq(programmes.id, app.programmeId));
  const [university] = await db.select().from(universities).where(eq(universities.id, app.universityId));
  const [latest] = await db
    .select({ id: formVersions.id, version: formVersions.version })
    .from(formVersions)
    .where(and(eq(formVersions.formId, version.formId), eq(formVersions.status, "published")));
  const docs = await vaultDocuments(userId);
  const def = version.definition as FormDefinition;
  const answers = (resp?.answers ?? {}) as Answers;
  const progress = computeProgress(def, answers, { documents: docs });
  const pays = await db.select().from(payments).where(eq(payments.applicationId, app.id)).orderBy(desc(payments.createdAt));
  const [submission] = await db.select().from(submissionRecords).where(eq(submissionRecords.applicationId, app.id));
  const events = await db.select().from(applicationEvents).where(eq(applicationEvents.applicationId, app.id)).orderBy(applicationEvents.createdAt);
  return {
    application: app,
    university,
    programme,
    version: { id: version.id, version: version.version, admissionCycle: version.admissionCycle, publishedAt: version.publishedAt },
    upgradeAvailable: latest && latest.id !== version.id && EDITABLE.includes(app.status as AppStatus) ? latest : null,
    definition: def,
    answers,
    provenance: (resp?.provenance ?? {}) as Provenance,
    revision: resp?.revision ?? 0,
    progress,
    documents: docs,
    payments: pays,
    submission: submission ?? null,
    events,
  };
}

function statusForProgress(current: AppStatus, errors: number, touched: boolean): AppStatus {
  if (!EDITABLE.includes(current)) return current;
  if (errors === 0) return "ready_for_review";
  return touched ? "incomplete" : "draft";
}

/**
 * Autosave. Uses optimistic concurrency: the client sends the revision it
 * last saw; if another tab saved in between, the save is rejected with 409
 * and the client reloads instead of silently overwriting.
 */
export async function saveAnswers(userId: string, appId: string, input: { answers: Answers; revision: number }) {
  return db.transaction(async (tx) => {
    const app = await getOwnedApplication(userId, appId, tx);
    if (!EDITABLE.includes(app.status as AppStatus)) throw new HttpError(409, "This application is finalised and can no longer be edited");
    const [version] = await tx.select().from(formVersions).where(eq(formVersions.id, app.formVersionId));
    const def = version.definition as FormDefinition;
    const [resp] = await tx.select().from(formResponses).where(eq(formResponses.applicationId, appId)).for("update");
    if (resp.revision !== input.revision) throw new HttpError(409, "This application was changed in another tab. Reload to continue.", { revision: resp.revision });

    const clean = sanitizeAnswers(def, input.answers);
    const provenance = markStudentEdits(resp.answers as Answers, clean, resp.provenance as Provenance);
    const docs = await vaultDocuments(userId, tx);
    const progress = computeProgress(def, clean, { documents: docs });
    const [saved] = await tx
      .update(formResponses)
      .set({ answers: clean, provenance, revision: resp.revision + 1, updatedAt: new Date() })
      .where(and(eq(formResponses.applicationId, appId), eq(formResponses.revision, input.revision)))
      .returning({ revision: formResponses.revision });
    if (!saved) throw new HttpError(409, "Concurrent edit detected. Reload to continue.");

    const next = statusForProgress(app.status as AppStatus, progress.errors.length, true);
    await tx.update(applications).set({ completionPercent: progress.percent, updatedAt: new Date() }).where(eq(applications.id, appId));
    if (next !== app.status) await transition(tx, appId, next, "system", { actorUserId: userId });
    return { revision: saved.revision, progress, provenance, answers: clean, status: next };
  });
}

/** Re-run profile mapping (e.g. after the student updated their profile or vault). */
export async function resyncApplication(userId: string, appId: string) {
  return db.transaction(async (tx) => {
    const app = await getOwnedApplication(userId, appId, tx);
    if (!EDITABLE.includes(app.status as AppStatus)) throw new HttpError(409, "Finalised applications are not re-synced");
    const [version] = await tx.select().from(formVersions).where(eq(formVersions.id, app.formVersionId));
    const def = version.definition as FormDefinition;
    const [resp] = await tx.select().from(formResponses).where(eq(formResponses.applicationId, appId)).for("update");
    const profile = await buildProfile(userId, tx);
    const docs = await vaultDocuments(userId, tx);
    const r = syncWithProfile(def, resp.answers as Answers, resp.provenance as Provenance, { profile, documents: docs });
    const progress = computeProgress(def, r.answers, { documents: docs });
    await tx
      .update(formResponses)
      .set({ answers: r.answers, provenance: r.provenance, revision: resp.revision + 1, updatedAt: new Date() })
      .where(eq(formResponses.applicationId, appId));
    await tx.update(applications).set({ completionPercent: progress.percent }).where(eq(applications.id, appId));
    const next = statusForProgress(app.status as AppStatus, progress.errors.length, true);
    if (next !== app.status) await transition(tx, appId, next, "system", { actorUserId: userId });
    return { summary: r.summary, revision: resp.revision + 1 };
  });
}

/** Move a draft onto the latest published version of its form. */
export async function upgradeFormVersion(userId: string, appId: string) {
  return db.transaction(async (tx) => {
    const app = await getOwnedApplication(userId, appId, tx);
    if (!EDITABLE.includes(app.status as AppStatus)) throw new HttpError(409, "Finalised applications keep their original form version");
    const [cur] = await tx.select().from(formVersions).where(eq(formVersions.id, app.formVersionId));
    const [latest] = await tx.select().from(formVersions).where(and(eq(formVersions.formId, cur.formId), eq(formVersions.status, "published")));
    if (!latest || latest.id === cur.id) throw new HttpError(409, "Already on the latest version");
    const [resp] = await tx.select().from(formResponses).where(eq(formResponses.applicationId, appId)).for("update");
    const m = migrateAnswers(cur.definition as FormDefinition, latest.definition as FormDefinition, resp.answers as Answers, resp.provenance as Provenance);
    const profile = await buildProfile(userId, tx);
    const docs = await vaultDocuments(userId, tx);
    const synced = syncWithProfile(latest.definition as FormDefinition, m.answers, m.provenance, { profile, documents: docs });
    await tx.update(formResponses).set({ answers: synced.answers, provenance: synced.provenance, revision: resp.revision + 1 }).where(eq(formResponses.applicationId, appId));
    await tx.update(applications).set({ formVersionId: latest.id, updatedAt: new Date() }).where(eq(applications.id, appId));
    await recordEvent(tx, { applicationId: appId, from: app.status as AppStatus, to: app.status as AppStatus, evidence: "system", actorUserId: userId, note: `Moved from form v${cur.version} to v${latest.version}; ${m.dropped.length} answer(s) dropped` });
    return { carried: m.carried.length, dropped: m.dropped };
  });
}

/**
 * Finalise: server re-validates everything, strips hidden answers, and writes
 * an immutable snapshot of the form version, answers, profile and documents.
 */
export async function finalizeApplication(userId: string, appId: string) {
  return db.transaction(async (tx) => {
    const app = await getOwnedApplication(userId, appId, tx);
    await tx.select().from(applications).where(eq(applications.id, appId)).for("update");
    if (app.status !== "ready_for_review") throw new HttpError(409, "Complete every required field before finalising");
    const [version] = await tx.select().from(formVersions).where(eq(formVersions.id, app.formVersionId));
    const def = version.definition as FormDefinition;
    const [resp] = await tx.select().from(formResponses).where(eq(formResponses.applicationId, appId)).for("update");
    const docs = await vaultDocuments(userId, tx);
    const answers = pruneHidden(def, resp.answers as Answers);
    const progress = computeProgress(def, answers, { documents: docs });
    if (progress.errors.length) throw new HttpError(422, "Some answers are missing or invalid", progress.errors.slice(0, 20));

    const docIds = collectDocumentIds(def, answers);
    const docRows = docIds.length
      ? await tx.select().from(documents).where(and(eq(documents.userId, userId), inArray(documents.id, docIds)))
      : [];
    if (docRows.length !== docIds.length) throw new HttpError(422, "A referenced document is missing from your vault");
    const docMeta = docRows.map((d) => ({ id: d.id, category: d.category, name: d.originalName, sha256: d.sha256, scanStatus: d.scanStatus }));
    const profile = await buildProfile(userId, tx);
    const contentHash = sha256(JSON.stringify({ answers, profile, docMeta, def: version.definitionHash }));

    await tx.update(formResponses).set({ answers, revision: resp.revision + 1 }).where(eq(formResponses.applicationId, appId));
    await tx.insert(applicationSnapshots).values({
      applicationId: appId,
      formVersionId: version.id,
      definitionHash: hashDefinition(def),
      answers,
      provenance: resp.provenance,
      profileSnapshot: profile,
      documents: docMeta,
      contentHash,
    });
    for (const d of docRows) {
      await tx.insert(documentPermissions).values({ documentId: d.id, applicationId: appId }).onConflictDoNothing();
    }
    await tx.update(applications).set({ finalizedAt: new Date(), completionPercent: 100 }).where(eq(applications.id, appId));
    await transition(tx, appId, "payment_pending", "system", { actorUserId: userId, note: "Application finalised" });
    await audit({ actorUserId: userId, action: "application.finalize", entityType: "application", entityId: appId, metadata: { contentHash } }, tx);
    return { contentHash };
  });
}

function collectDocumentIds(def: FormDefinition, answers: Answers): string[] {
  const ids = new Set<string>();
  for (const s of def.sections)
    for (const f of s.fields) {
      if (f.type === "file" && typeof answers[f.id] === "string") ids.add(answers[f.id] as string);
    }
  return [...ids];
}

/** Student-assisted official submission: student enters the university's reference. */
export async function reportOfficialSubmission(userId: string, appId: string, officialReference: string) {
  return db.transaction(async (tx) => {
    const app = await getOwnedApplication(userId, appId, tx);
    const [uni] = await tx.select().from(universities).where(eq(universities.id, app.universityId));
    if (!["awaiting_official_submission", "student_reported_submitted"].includes(app.status)) {
      throw new HttpError(409, "Complete the OneStop payment before recording an official submission");
    }
    await tx
      .insert(submissionRecords)
      .values({ applicationId: appId, channel: "student_assisted", officialReference, portalUrl: uni.applicationPortalUrl, evidence: "student_reported", reportedAt: new Date() })
      .onConflictDoUpdate({ target: submissionRecords.applicationId, set: { officialReference, reportedAt: new Date(), updatedAt: new Date() } });
    if (app.status === "awaiting_official_submission") {
      await transition(tx, appId, "student_reported_submitted", "student_reported", { actorUserId: userId, note: `Official reference ${officialReference}` });
    }
  });
}

export async function attachAcknowledgement(userId: string, appId: string, documentId: string) {
  return db.transaction(async (tx) => {
    const app = await getOwnedApplication(userId, appId, tx);
    const [doc] = await tx.select().from(documents).where(and(eq(documents.id, documentId), eq(documents.userId, userId), eq(documents.status, "active")));
    if (!doc) throw notFound("Document not found");
    if (doc.scanStatus === "infected" || doc.scanStatus === "pending") throw new HttpError(422, "This document cannot be used");
    if (!["awaiting_official_submission", "student_reported_submitted"].includes(app.status)) {
      throw new HttpError(409, "This application is not awaiting submission proof");
    }
    const [uni] = await tx.select().from(universities).where(eq(universities.id, app.universityId));
    await tx
      .insert(submissionRecords)
      .values({ applicationId: appId, channel: "student_assisted", portalUrl: uni.applicationPortalUrl, acknowledgementDocumentId: documentId, evidence: "document_supported", reportedAt: new Date() })
      .onConflictDoUpdate({ target: submissionRecords.applicationId, set: { acknowledgementDocumentId: documentId, evidence: "document_supported", updatedAt: new Date() } });
    await tx.insert(documentPermissions).values({ documentId, applicationId: appId }).onConflictDoNothing();
    await transition(tx, appId, "submission_proof_uploaded", "document_supported", { actorUserId: userId, evidenceDocumentId: documentId });
  });
}

export async function withdrawApplication(userId: string, appId: string) {
  return db.transaction(async (tx) => {
    await getOwnedApplication(userId, appId, tx);
    await transition(tx, appId, "withdrawn", "student_reported", { actorUserId: userId, note: "Withdrawn by student" });
  });
}

/** Admin records a status the university confirmed (e.g. by email or partner portal). */
export async function adminSetStatus(adminId: string, appId: string, to: AppStatus, note: string) {
  return db.transaction(async (tx) => {
    const app = await transition(tx, appId, to, "university_confirmed", { actorUserId: adminId, note });
    if (to === "university_verified") {
      await tx.update(submissionRecords).set({ evidence: "university_confirmed", verifiedAt: new Date(), verifiedBy: adminId }).where(eq(submissionRecords.applicationId, appId));
    }
    await audit({ actorUserId: adminId, action: "application.status", entityType: "application", entityId: appId, metadata: { to, note } }, tx);
    await notify({ userId: app.userId, kind: "application_status", title: "Application status updated", body: `Your application ${app.reference} is now: ${to.replace(/_/g, " ")}.`, link: `/dashboard/applications/${appId}`, email: true }, tx);
    return app;
  });
}

export async function listApplications(userId: string) {
  return db
    .select({
      id: applications.id,
      reference: applications.reference,
      status: applications.status,
      completion: applications.completionPercent,
      updatedAt: applications.updatedAt,
      universityName: universities.name,
      universitySlug: universities.slug,
      programmeName: programmes.name,
      deadline: programmes.deadline,
      formVersion: formVersions.version,
    })
    .from(applications)
    .innerJoin(universities, eq(universities.id, applications.universityId))
    .innerJoin(programmes, eq(programmes.id, applications.programmeId))
    .innerJoin(formVersions, eq(formVersions.id, applications.formVersionId))
    .where(eq(applications.userId, userId))
    .orderBy(sql`${applications.status} = 'withdrawn'`, desc(applications.updatedAt));
}
