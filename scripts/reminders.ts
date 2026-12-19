// Sends deadline and progress reminders. Run on a schedule (e.g. hourly cron).
// Idempotent: each reminder has a dedupe key, so re-running never double-sends.
import "./load-env";
import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { closeDb, db } from "@/lib/db";
import { applications, programmes, universities } from "@/lib/db/schema";
import { notify } from "@/lib/notifications/service";

const OPEN = ["draft", "incomplete", "ready_for_review", "payment_pending"] as const;
const DEADLINE_WINDOWS = [1, 3, 7]; // smallest matching window wins, one reminder per window
let sent = 0;

// 1. Programme deadlines approaching for applications not yet finalised.
const rows = await db
  .select({
    id: applications.id,
    userId: applications.userId,
    reference: applications.reference,
    status: applications.status,
    programme: programmes.name,
    university: universities.name,
    deadline: programmes.deadline,
    daysLeft: sql<number>`(${programmes.deadline} - current_date)`,
  })
  .from(applications)
  .innerJoin(programmes, eq(programmes.id, applications.programmeId))
  .innerJoin(universities, eq(universities.id, applications.universityId))
  .where(and(inArray(applications.status, [...OPEN]), isNotNull(programmes.deadline), sql`${programmes.deadline} >= current_date`));

for (const r of rows) {
  const window = DEADLINE_WINDOWS.find((d) => r.daysLeft <= d);
  if (window === undefined) continue;
  const ok = await notify({
    userId: r.userId,
    kind: "deadline",
    title: `${r.university}: deadline in ${r.daysLeft === 0 ? "less than a day" : `${r.daysLeft} day${r.daysLeft === 1 ? "" : "s"}`}`,
    body: `Your ${r.programme} application (${r.reference}) is not finalised yet. The deadline shown is the one recorded on OneStop; always confirm it on the university's official website.`,
    link: `/dashboard/applications/${r.id}`,
    dedupeKey: `deadline:${r.id}:${window}d`,
    email: true,
  });
  if (ok) sent++;
}

// 2. Applications idle for 3+ days while incomplete.
const idle = await db
  .select({ id: applications.id, userId: applications.userId, reference: applications.reference, pct: applications.completionPercent })
  .from(applications)
  .where(and(inArray(applications.status, ["draft", "incomplete"]), lt(applications.updatedAt, sql`now() - interval '3 days'`)));
for (const a of idle) {
  const week = Math.floor(Date.now() / (7 * 86400_000));
  const ok = await notify({
    userId: a.userId,
    kind: "incomplete",
    title: `Application ${a.reference} is ${a.pct}% complete`,
    body: "Pick up where you left off. Your answers are saved.",
    link: `/dashboard/applications/${a.id}`,
    dedupeKey: `idle:${a.id}:${week}`,
  });
  if (ok) sent++;
}

// 3. Paid but not yet submitted on the official portal.
const waiting = await db
  .select({ id: applications.id, userId: applications.userId, reference: applications.reference })
  .from(applications)
  .where(and(inArray(applications.status, ["payment_successful", "awaiting_official_submission"]), lt(applications.updatedAt, sql`now() - interval '2 days'`)));
for (const a of waiting) {
  const ok = await notify({
    userId: a.userId,
    kind: "official_submission",
    title: `Submit ${a.reference} on the university portal`,
    body: "OneStop has prepared your application, but it is not submitted until you complete it on the university's official portal and record the reference here.",
    link: `/dashboard/applications/${a.id}/submit`,
    dedupeKey: `handoff:${a.id}`,
    email: true,
  });
  if (ok) sent++;
}

console.log(`Reminders sent: ${sent}`);
await closeDb();
