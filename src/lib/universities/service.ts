import "server-only";
import { and, asc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { db } from "../db";
import { applicationForms, documentRequirements, eligibilityRules, formVersions, programmes, universities } from "../db/schema";

export interface UniversityFilters {
  q?: string;
  state?: string;
  city?: string;
  degree?: string;
  specialization?: string;
  maxFee?: number;
  deadlineAfter?: string;
  formAvailable?: boolean;
}

export async function searchUniversities(f: UniversityFilters) {
  const uniConds: SQL[] = [eq(universities.published, true)];
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, "\\$&").slice(0, 80)}%`;
    uniConds.push(or(ilike(universities.name, like), ilike(universities.city, like), sql`exists (select 1 from programmes p where p.university_id = ${universities.id} and p.name ilike ${like})`)!);
  }
  if (f.state) uniConds.push(eq(universities.state, f.state));
  if (f.city) uniConds.push(ilike(universities.city, f.city.replace(/[%_\\]/g, "")));

  const progConds: SQL[] = [eq(programmes.active, true)];
  if (f.degree) progConds.push(eq(programmes.degree, f.degree));
  if (f.specialization) progConds.push(ilike(programmes.specialization, `%${f.specialization.replace(/[%_\\]/g, "")}%`));
  if (f.maxFee !== undefined) progConds.push(lte(programmes.universityFeeInr, f.maxFee));
  if (f.deadlineAfter) progConds.push(gte(programmes.deadline, f.deadlineAfter));
  const progFiltered = !!(f.degree || f.specialization || f.maxFee !== undefined || f.deadlineAfter);

  const unis = await db.select().from(universities).where(and(...uniConds)).orderBy(asc(universities.isDemo), asc(universities.name));
  if (!unis.length) return [];
  const progs = await db.select().from(programmes).where(and(inArray(programmes.universityId, unis.map((u) => u.id)), ...progConds));
  const forms = await db
    .select({ universityId: applicationForms.universityId, programmeIds: applicationForms.programmeIds })
    .from(applicationForms)
    .innerJoin(formVersions, and(eq(formVersions.formId, applicationForms.id), eq(formVersions.status, "published")));
  const withForm = new Set(forms.map((x) => x.universityId));

  return unis
    .map((u) => ({ ...u, programmes: progs.filter((p) => p.universityId === u.id), formAvailable: withForm.has(u.id) }))
    .filter((u) => (!progFiltered || u.programmes.length > 0) && (!f.formAvailable || u.formAvailable));
}

export async function filterOptions() {
  const states = await db.selectDistinct({ v: universities.state }).from(universities).where(eq(universities.published, true));
  const degrees = await db.selectDistinct({ v: programmes.degree }).from(programmes);
  return { states: states.map((s) => s.v).filter(Boolean).sort() as string[], degrees: degrees.map((d) => d.v).sort() };
}

export async function universityBySlug(slug: string) {
  const [u] = await db.select().from(universities).where(and(eq(universities.slug, slug), eq(universities.published, true)));
  if (!u) return null;
  const progs = await db.select().from(programmes).where(eq(programmes.universityId, u.id)).orderBy(asc(programmes.name));
  const rules = progs.length ? await db.select().from(eligibilityRules).where(inArray(eligibilityRules.programmeId, progs.map((p) => p.id))) : [];
  const docs = await db.select().from(documentRequirements).where(eq(documentRequirements.universityId, u.id));
  const forms = await db
    .select({ id: applicationForms.id, programmeIds: applicationForms.programmeIds, version: formVersions.version, cycle: formVersions.admissionCycle, publishedAt: formVersions.publishedAt })
    .from(applicationForms)
    .innerJoin(formVersions, and(eq(formVersions.formId, applicationForms.id), eq(formVersions.status, "published")))
    .where(eq(applicationForms.universityId, u.id));
  const hasForm = (programmeId: string) => forms.some((f) => f.programmeIds.length === 0 || f.programmeIds.includes(programmeId));
  return { university: u, programmes: progs.map((p) => ({ ...p, formAvailable: hasForm(p.id), rules: rules.filter((r) => r.programmeId === p.id) })), documents: docs, forms };
}
