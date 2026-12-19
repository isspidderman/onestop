import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/ActionForm";
import { TrustBadges } from "@/components/universities/TrustBadges";
import { Card, CardHeader, Field, fmtDate, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { programmes, universities } from "@/lib/db/schema";

const nul = (v: string) => (v === "" ? null : v);

export default async function UniAdmin({ params }: { params: Promise<{ id: string }> }) {
  const s = await adminPage("universities.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [u] = await db.select().from(universities).where(eq(universities.id, id));
  if (!u) notFound();
  const progs = await db.select().from(programmes).where(eq(programmes.universityId, id));
  return (
    <>
      <Link href="/admin/universities" className="text-sm text-muted hover:text-ink">← Universities</Link>
      <div className="mt-2"><PageHeader title={u.name} action={<TrustBadges dataStatus={u.dataStatus} partnership={u.partnershipStatus} isDemo={u.isDemo} verifiedAt={u.verifiedAt} />} /></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Details" />
          <div className="p-5">
            <ActionForm action={`/api/admin/universities/${id}`} method="PUT" submit="Save" transform={(f) => ({ name: f.name, slug: f.slug, city: nul(f.city), state: nul(f.state), website: nul(f.website), applicationPortalUrl: nul(f.applicationPortalUrl), description: nul(f.description), officialProcess: nul(f.officialProcess), sourceUrl: nul(f.sourceUrl) })}>
              <Field label="Name" htmlFor="n"><Input id="n" name="name" defaultValue={u.name} /></Field>
              <Field label="Slug" htmlFor="s"><Input id="s" name="slug" defaultValue={u.slug} /></Field>
              <div className="grid grid-cols-2 gap-3"><Field label="City" htmlFor="c"><Input id="c" name="city" defaultValue={u.city ?? ""} /></Field><Field label="State" htmlFor="st"><Input id="st" name="state" defaultValue={u.state ?? ""} /></Field></div>
              <Field label="Official website" htmlFor="w"><Input id="w" name="website" defaultValue={u.website ?? ""} /></Field>
              <Field label="Official application portal" htmlFor="p"><Input id="p" name="applicationPortalUrl" defaultValue={u.applicationPortalUrl ?? ""} /></Field>
              <Field label="Source of information (URL)" htmlFor="src"><Input id="src" name="sourceUrl" defaultValue={u.sourceUrl ?? ""} /></Field>
              <Field label="Description" htmlFor="d"><Textarea id="d" name="description" defaultValue={u.description ?? ""} /></Field>
              <Field label="Official application process" htmlFor="op"><Textarea id="op" name="officialProcess" defaultValue={u.officialProcess ?? ""} /></Field>
            </ActionForm>
          </div>
        </Card>
        <div className="space-y-6">
          {s.permissions.has("universities.verify") && (
            <Card>
              <CardHeader title="Verification" description={u.verifiedAt ? `Last verified ${fmtDate(u.verifiedAt)}` : "Not verified"} />
              <div className="p-5">
                <ActionForm action={`/api/admin/universities/${id}`} method="PUT" submit="Update verification" transform={(f) => ({ dataStatus: f.dataStatus })}>
                  <Select name="dataStatus" defaultValue={u.dataStatus}><option value="verified">Verified against official source today</option><option value="unverified">Unverified</option></Select>
                </ActionForm>
              </div>
            </Card>
          )}
          {s.permissions.has("integrations.manage") && (
            <Card>
              <CardHeader title="Partnership" description="Only record a partnership backed by a signed agreement." />
              <div className="p-5">
                <ActionForm action={`/api/admin/universities/${id}`} method="PUT" submit="Update partnership" transform={(f) => ({ partnership: { status: f.status, agreementReference: f.ref } })}>
                  <Select name="status" defaultValue={u.partnershipStatus}><option value="none">No partnership</option><option value="partner">Partner</option></Select>
                  <Input name="ref" placeholder="Agreement reference (required)" required minLength={3} />
                </ActionForm>
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title="Programmes" />
            <ul className="divide-y divide-line text-sm">
              {progs.map((p) => <li key={p.id} className="flex justify-between px-5 py-2"><span>{p.name}</span><span className="text-muted">{p.deadline ? fmtDate(p.deadline) : "no deadline"} · {p.universityFeeInr != null ? `₹${p.universityFeeInr}` : "fee ?"}</span></li>)}
            </ul>
            <div className="border-t border-line p-5">
              <ActionForm action="/api/admin/programmes" submit="Add programme" transform={(f) => ({ universityId: id, name: f.name, degree: f.degree, level: f.level, admissionCycle: f.cycle, deadline: nul(f.deadline), universityFeeInr: f.fee ? Number(f.fee) : null, specialization: nul(f.spec) })}>
                <div className="grid grid-cols-2 gap-3">
                  <Input name="name" placeholder="Programme name" required />
                  <Input name="degree" placeholder="Degree (B.Tech)" required />
                  <Select name="level"><option value="ug">UG</option><option value="pg">PG</option></Select>
                  <Input name="spec" placeholder="Specialisation" />
                  <Input name="cycle" placeholder="Cycle" defaultValue="2027" required />
                  <Input name="deadline" type="date" aria-label="Deadline" />
                  <Input name="fee" type="number" placeholder="University fee ₹" />
                </div>
              </ActionForm>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
