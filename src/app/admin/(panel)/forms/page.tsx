import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { NewFormButton } from "@/components/admin/NewFormButton";
import { Badge, Card, fmtDate, PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { applicationForms, formVersions, universities } from "@/lib/db/schema";

export const metadata = { title: "Form studio" };

export default async function Forms() {
  await adminPage("forms.edit");
  const forms = await db.select({ f: applicationForms, uni: universities.name }).from(applicationForms).innerJoin(universities, eq(universities.id, applicationForms.universityId)).orderBy(universities.name);
  const versions = await db.select().from(formVersions).orderBy(desc(formVersions.version));
  const unis = await db.select({ id: universities.id, name: universities.name }).from(universities).orderBy(universities.name);
  return (
    <>
      <PageHeader title="Form studio" description="Recreate each university's application form as configuration. Publishing creates an immutable version; existing applications keep theirs." action={<NewFormButton universities={unis} />} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-5 py-3">University / form</th><th className="px-5 py-3">Published</th><th className="px-5 py-3">Draft</th><th className="px-5 py-3">Versions</th></tr></thead>
          <tbody className="divide-y divide-line">
            {forms.map(({ f, uni }) => {
              const vs = versions.filter((v) => v.formId === f.id);
              const pub = vs.find((v) => v.status === "published");
              const draft = vs.find((v) => v.status === "draft");
              return (
                <tr key={f.id}>
                  <td className="px-5 py-3"><Link href={`/admin/forms/${f.id}`} className="font-medium hover:text-brand-700">{uni}</Link><p className="text-muted">{f.name}</p></td>
                  <td className="px-5 py-3">{pub ? <><Badge tone="green">v{pub.version}</Badge> <span className="text-xs text-muted">{fmtDate(pub.publishedAt)} · cycle {pub.admissionCycle}</span></> : <Badge>None</Badge>}</td>
                  <td className="px-5 py-3">{draft ? <Badge tone="amber">v{draft.version} draft</Badge> : "—"}</td>
                  <td className="px-5 py-3">{vs.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </>
  );
}
