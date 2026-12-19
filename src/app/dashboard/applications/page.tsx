import Link from "next/link";
import { StatusBadge } from "@/components/applications/StatusBadge";
import { ButtonLink, Card, EmptyState, fmtDate, PageHeader, Progress } from "@/components/ui";
import { listApplications } from "@/lib/applications/service";
import { studentPage } from "@/lib/auth/guards";

export const metadata = { title: "Applications" };

export default async function Applications() {
  const s = await studentPage();
  const apps = await listApplications(s.user.id);
  return (
    <>
      <PageHeader title="Applications" description="Your application basket. Each university has its own form, progress and reference." action={<ButtonLink href="/universities" variant="accent">Add a university</ButtonLink>} />
      {apps.length === 0 ? (
        <EmptyState title="Your basket is empty" description="Browse universities and add programmes you want to apply to." action={<ButtonLink href="/universities">Find universities</ButtonLink>} />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-line bg-slate-50 text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="px-5 py-3 font-medium">University & programme</th><th className="px-5 py-3 font-medium">Reference</th><th className="px-5 py-3 font-medium">Progress</th><th className="px-5 py-3 font-medium">Deadline</th><th className="px-5 py-3 font-medium">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {apps.map((a) => (
                <tr key={a.id} className={a.status === "withdrawn" ? "opacity-60" : ""}>
                  <td className="px-5 py-4"><Link href={`/dashboard/applications/${a.id}`} className="font-medium hover:text-brand-700">{a.universityName}</Link><p className="text-muted">{a.programmeName} · Form v{a.formVersion}</p></td>
                  <td className="px-5 py-4 font-mono text-xs">{a.reference}</td>
                  <td className="w-40 px-5 py-4"><Progress value={a.completion} /><span className="text-xs text-muted">{a.completion}%</span></td>
                  <td className="px-5 py-4">{fmtDate(a.deadline)}</td>
                  <td className="px-5 py-4"><StatusBadge status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
