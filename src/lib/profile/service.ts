import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db, type DBOrTx } from "../db";
import { academicRecords, achievements, documents, entranceExams, studentProfiles, users } from "../db/schema";
import type { DocumentRef } from "../form-engine";

const PCM = ["physics", "chemistry", "mathematics", "maths"];

/**
 * Build the nested profile object that form mappings read from.
 * Derived values (PCM %) are only computed when all inputs are present.
 */
export async function buildProfile(userId: string, tx: DBOrTx = db) {
  const [u] = await tx.select().from(users).where(eq(users.id, userId));
  const [p] = await tx.select().from(studentProfiles).where(eq(studentProfiles.userId, userId));
  const acad = await tx.select().from(academicRecords).where(eq(academicRecords.userId, userId));
  const exams = await tx.select().from(entranceExams).where(eq(entranceExams.userId, userId));
  const ach = await tx.select().from(achievements).where(eq(achievements.userId, userId));
  const x = acad.find((a) => a.level === "class10");
  const xii = acad.find((a) => a.level === "class12");

  let pcm: number | null = null;
  if (xii?.subjects?.length) {
    const rows = xii.subjects.filter((s) => PCM.includes(s.subject.trim().toLowerCase()));
    const names = new Set(rows.map((r) => (r.subject.trim().toLowerCase() === "maths" ? "mathematics" : r.subject.trim().toLowerCase())));
    if (rows.length === 3 && names.size === 3 && rows.every((r) => r.max_marks > 0)) {
      pcm = Math.round((rows.reduce((a, r) => a + r.marks_obtained / r.max_marks, 0) / 3) * 10000) / 100;
    }
  }

  return {
    personal: {
      full_name: p?.fullName ?? null,
      date_of_birth: p?.dateOfBirth ?? null,
      gender: p?.gender ?? null,
      nationality: p?.nationality ?? null,
      category: p?.category ?? null,
      aadhaar_last4: p?.aadhaarLast4 ?? null,
    },
    contact: { email: u?.email ?? null, phone: u?.phoneVerifiedAt ? u.phone : null, alt_phone: p?.altPhone ?? null },
    address: {
      line1: p?.addressLine1 ?? null,
      line2: p?.addressLine2 ?? null,
      city: p?.city ?? null,
      district: p?.district ?? null,
      state: p?.state ?? null,
      pincode: p?.pincode ?? null,
      country: p?.country ?? null,
    },
    guardian: {
      father_name: p?.fatherName ?? null,
      mother_name: p?.motherName ?? null,
      primary_name: p?.guardianName ?? null,
      primary_relation: p?.guardianRelation ?? null,
      primary_phone: p?.guardianPhone ?? null,
      primary_email: p?.guardianEmail ?? null,
      primary_occupation: p?.guardianOccupation ?? null,
      annual_income: p?.annualIncome ?? null,
    },
    class10: x
      ? { board: x.board, school: x.school, passing_year: x.passingYear, percentage: x.percentage, cgpa: x.cgpa, roll_number: x.rollNumber }
      : {},
    class12: xii
      ? {
          board: xii.board,
          school: xii.school,
          stream: xii.stream,
          passing_year: xii.passingYear,
          result_status: xii.resultStatus,
          percentage: xii.percentage,
          pcm_percentage: pcm,
          roll_number: xii.rollNumber,
          subjects: xii.subjects,
        }
      : {},
    exams: exams.map((e) => ({ exam: e.exam, year: e.year, roll_number: e.rollNumber, score: e.score, percentile: e.percentile, rank: e.rank })),
    achievements: ach.map((a) => ({ kind: a.kind, title: a.title, level: a.level, year: a.year, description: a.description })),
  };
}

export async function vaultDocuments(userId: string, tx: DBOrTx = db): Promise<DocumentRef[]> {
  const rows = await tx
    .select()
    .from(documents)
    .where(and(eq(documents.userId, userId), eq(documents.status, "active")))
    .orderBy(desc(documents.createdAt));
  return rows.map((d) => ({
    id: d.id,
    category: d.category,
    name: d.originalName,
    // "skipped" (no AV configured) is treated as usable; infected/pending are not.
    scanStatus: d.scanStatus,
    createdAt: d.createdAt.toISOString(),
  }));
}

/** Rough completeness indicator for the dashboard. */
export function profileCompleteness(profile: Awaited<ReturnType<typeof buildProfile>>) {
  const checks = [
    profile.personal.full_name,
    profile.personal.date_of_birth,
    profile.personal.gender,
    profile.personal.nationality,
    profile.contact.phone,
    profile.address.line1,
    profile.address.city,
    profile.address.state,
    profile.address.pincode,
    profile.guardian.father_name || profile.guardian.primary_name,
    (profile.class10 as Record<string, unknown>).board,
    (profile.class10 as Record<string, unknown>).percentage,
    (profile.class12 as Record<string, unknown>).board,
    (profile.class12 as Record<string, unknown>).stream,
  ];
  const done = checks.filter((c) => c !== null && c !== undefined && c !== "").length;
  return Math.round((done / checks.length) * 100);
}
