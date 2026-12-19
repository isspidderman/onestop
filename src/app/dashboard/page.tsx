import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { StatusBadge } from "@/components/applications/StatusBadge";
import { Alert, ButtonLink, Card, CardHeader, EmptyState, fmtDate, PageHeader, Progress, Stat } from "@/components/ui";
import { listApplications } from "@/lib/applications/service";
import { studentPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { buildProfile, profileCompleteness, vaultDocuments } from "@/lib/profile/service";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const s = await studentPage();
  const [apps, profile, docs, notes] = await Promise.all([
    listApplications(s.user.id),
    buildProfile(s.user.id),
    vaultDocuments(s.user.id),
    db.select().from(notifications).where(eq(notifications.userId, s.user.id)).orderBy(desc(notifications.createdAt)).limit(5),
  ]);
  const active = apps.filter((a) => a.status !== "withdrawn");
  const completeness = profileCompleteness(profile);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = active.filter((a) => a.deadline && a.deadline >= today && ["draft", "incomplete", "ready_for_review", "payment_pending"].includes(a.status)).sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  const next = !s.user.phoneVerified
    ? { text: "Verify your mobile number", href: "/dashboard/profile#security" }
    : completeness < 100
      ? { text: "Complete your profile so forms can auto-fill", href: "/dashboard/profile" }
      : active.length === 0
        ? { text: "Add your first university", href: "/universities" }
        : null;

  return (
    <>
      <PageHeader title={`Hello${profile.personal.full_name ? `, ${String(profile.personal.full_name).split(" ")[0]}` : ""}`} description="Everything about your university applications, in one place." action={<ButtonLink href="/universities" variant="accent">Add a university</ButtonLink>} />
      {next && (
        <div className="mb-6">
          <Alert tone="blue" title="Next step">
            <Link href={next.href} className="underline">{next.text}</Link>
          </Alert>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Active applications" value={active.length} />
        <Stat label="Ready or finalised" value={active.filter((a) => !["draft", "incomplete"].includes(a.status)).length} />
        <Card className="p-5">
          <p className="text-sm text-muted">Profile completeness</p>
          <p className="mt-1 text-2xl font-semibold">{completeness}%</p>
          <Progress value={completeness} className="mt-2" />
        </Card>
        <Stat label="Documents in vault" value={docs.length} hint={docs.some((d) => d.scanStatus === "infected") ? "A file was blocked" : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Your applications" action={<Link href="/dashboard/applications" className="text-sm text-brand-700">View all</Link>} />
          {active.length === 0 ? (
            <div className="p-5"><EmptyState title="No applications yet" description="Find a university and add a programme to your basket." action={<ButtonLink href="/universities">Browse universities</ButtonLink>} /></div>
          ) : (
            <ul className="divide-y divide-line">
              {active.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <Link href={`/dashboard/applications/${a.id}`} className="flex flex-col gap-2 px-5 py-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{a.universityName}</p>
                      <p className="truncate text-sm text-muted">{a.programmeName} · {a.reference}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="w-28"><Progress value={a.completion} /><p className="mt-1 text-right text-xs text-muted">{a.completion}%</p></div>
                      <StatusBadge status={a.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Upcoming deadlines" />
            <ul className="divide-y divide-line text-sm">
              {upcoming.length === 0 && <li className="px-5 py-4 text-muted">No upcoming deadlines for unfinished applications.</li>}
              {upcoming.slice(0, 5).map((a) => (
                <li key={a.id} className="flex justify-between gap-2 px-5 py-3"><span className="truncate">{a.universityName}</span><span className="shrink-0 font-medium">{fmtDate(a.deadline)}</span></li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Recent notifications" action={<Link href="/dashboard/notifications" className="text-sm text-brand-700">All</Link>} />
            <ul className="divide-y divide-line text-sm">
              {notes.length === 0 && <li className="px-5 py-4 text-muted">Nothing yet.</li>}
              {notes.map((n) => (
                <li key={n.id} className="px-5 py-3"><p className={n.readAt ? "text-muted" : "font-medium"}>{n.title}</p><p className="text-xs text-muted">{fmtDate(n.createdAt)}</p></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
