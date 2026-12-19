import Link from "next/link";
import { Badge, Card, EmptyState, fmtDate, PageHeader } from "@/components/ui";
import { filterOptions, searchUniversities } from "@/lib/universities/service";
import { TrustBadges } from "@/components/universities/TrustBadges";

export const metadata = { title: "Universities" };

type SP = Promise<Record<string, string | undefined>>;

export default async function Universities({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const maxFee = sp.maxFee && /^\d+$/.test(sp.maxFee) ? Number(sp.maxFee) : undefined;
  const deadlineAfter = sp.open === "1" ? new Date().toISOString().slice(0, 10) : undefined;
  const [results, opts] = await Promise.all([
    searchUniversities({ q: sp.q, state: sp.state, city: sp.city, degree: sp.degree, specialization: sp.specialization, maxFee, deadlineAfter, formAvailable: sp.form === "1" }),
    filterOptions(),
  ]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageHeader title="Find universities" description="Search programmes, check eligibility and see which universities you can apply to through OneStop." />
      <form className="mb-8 grid gap-3 rounded-xl border border-line bg-white p-4 shadow-sm md:grid-cols-6" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Search university, city or programme" className="rounded-lg border border-line px-3 py-2 text-sm md:col-span-2" aria-label="Search" />
        <select name="state" defaultValue={sp.state ?? ""} className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="State">
          <option value="">All states</option>
          {opts.states.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select name="degree" defaultValue={sp.degree ?? ""} className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Degree">
          <option value="">All degrees</option>
          {opts.degrees.map((d) => <option key={d}>{d}</option>)}
        </select>
        <input name="specialization" defaultValue={sp.specialization} placeholder="Specialisation" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Specialisation" />
        <input name="maxFee" defaultValue={sp.maxFee} inputMode="numeric" placeholder="Max univ. fee ₹" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Maximum university application fee" />
        <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="open" value="1" defaultChecked={sp.open === "1"} /> Deadline not passed</label>
        <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="form" value="1" defaultChecked={sp.form === "1"} /> OneStop form available</label>
        <div className="flex gap-2 md:col-span-4 md:justify-end">
          <Link href="/universities" className="px-3 py-2 text-sm text-muted hover:text-ink">Clear</Link>
          <button className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">Apply filters</button>
        </div>
      </form>

      {results.length === 0 ? (
        <EmptyState title="No universities match these filters" description="Try removing a filter." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {results.map((u) => (
            <Link key={u.id} href={`/universities/${u.slug}`} className="group">
              <Card className="h-full p-5 transition group-hover:border-brand-500/40 group-hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold group-hover:text-brand-700">{u.name}</h3>
                    <p className="text-sm text-muted">{[u.city, u.state].filter(Boolean).join(", ")}</p>
                  </div>
                  {u.formAvailable ? <Badge tone="teal">Apply on OneStop</Badge> : <Badge>Listing only</Badge>}
                </div>
                <div className="mt-3"><TrustBadges dataStatus={u.dataStatus} partnership={u.partnershipStatus} isDemo={u.isDemo} verifiedAt={u.verifiedAt} /></div>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {u.programmes.slice(0, 3).map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span className="truncate">{p.name}</span>
                      <span className="shrink-0 text-muted">{p.deadline ? `Closes ${fmtDate(p.deadline)}` : "Deadline not verified"}</span>
                    </li>
                  ))}
                  {u.programmes.length === 0 && <li className="text-muted">Programmes not yet listed</li>}
                </ul>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
