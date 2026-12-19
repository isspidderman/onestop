import Link from "next/link";
import { ActionForm } from "@/components/admin/ActionForm";
import { TrustBadges } from "@/components/universities/TrustBadges";
import { Card, CardHeader, Field, Input, PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { universities } from "@/lib/db/schema";

export const metadata = { title: "Universities" };

export default async function Unis() {
  await adminPage("universities.manage");
  const rows = await db.select().from(universities).orderBy(universities.name);
  return (
    <>
      <PageHeader title="Universities" description="New entries start as unverified with no partnership. Verification needs the universities.verify permission." />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <ul className="divide-y divide-line">
            {rows.map((u) => (
              <li key={u.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div><Link href={`/admin/universities/${u.id}`} className="font-medium hover:text-brand-700">{u.name}</Link><p className="text-sm text-muted">{[u.city, u.state].filter(Boolean).join(", ")}</p></div>
                <TrustBadges dataStatus={u.dataStatus} partnership={u.partnershipStatus} isDemo={u.isDemo} verifiedAt={u.verifiedAt} />
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Add university" />
          <div className="p-5">
            <ActionForm action="/api/admin/universities" submit="Add" transform={(f) => ({ ...f, website: f.website || null, applicationPortalUrl: f.applicationPortalUrl || null })}>
              <Field label="Name" htmlFor="n"><Input id="n" name="name" required /></Field>
              <Field label="Slug" htmlFor="s" hint="lowercase-with-dashes"><Input id="s" name="slug" required pattern="[a-z0-9-]{3,100}" /></Field>
              <Field label="City" htmlFor="c"><Input id="c" name="city" /></Field>
              <Field label="State" htmlFor="st"><Input id="st" name="state" /></Field>
              <Field label="Official website (https)" htmlFor="w"><Input id="w" name="website" type="url" /></Field>
              <Field label="Official application portal (https)" htmlFor="p"><Input id="p" name="applicationPortalUrl" type="url" /></Field>
            </ActionForm>
          </div>
        </Card>
      </div>
    </>
  );
}
