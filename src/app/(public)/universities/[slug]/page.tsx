import { notFound } from "next/navigation";
import Link from "next/link";
import { Alert, Badge, Card, CardHeader, fmtDate } from "@/components/ui";
import { TrustBadges } from "@/components/universities/TrustBadges";
import { AddToBasket } from "@/components/universities/AddToBasket";
import { getSession } from "@/lib/auth/session";
import { buildProfile } from "@/lib/profile/service";
import { categoryLabel } from "@/lib/storage/files";
import { evaluateEligibility } from "@/lib/universities/eligibility";
import { universityBySlug } from "@/lib/universities/service";
import { safeExternalUrl } from "@/lib/security/url";

export default async function UniversityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await universityBySlug(slug);
  if (!data) notFound();
  const { university: u, programmes, documents } = data;
  const session = await getSession();
  const isStudent = !!session?.user.roles.some((r) => r.key === "student");
  const profile = isStudent ? await buildProfile(session!.user.id) : null;
  const website = safeExternalUrl(u.website);
  const portal = safeExternalUrl(u.applicationPortalUrl);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Link href="/universities" className="text-sm text-muted hover:text-ink">← All universities</Link>
      <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{u.name}</h1>
          <p className="mt-1 text-muted">{[u.city, u.state].filter(Boolean).join(", ")}</p>
          <div className="mt-3"><TrustBadges dataStatus={u.dataStatus} partnership={u.partnershipStatus} isDemo={u.isDemo} verifiedAt={u.verifiedAt} /></div>
        </div>
        <div className="flex gap-2 text-sm">
          {website && <a href={website} target="_blank" rel="noopener noreferrer nofollow" className="rounded-lg border border-line bg-white px-3 py-2 hover:bg-slate-50">Official website ↗</a>}
          {portal && <a href={portal} target="_blank" rel="noopener noreferrer nofollow" className="rounded-lg border border-line bg-white px-3 py-2 hover:bg-slate-50">Official portal ↗</a>}
        </div>
      </div>

      {u.dataStatus !== "verified" && (
        <div className="mt-6">
          <Alert tone="amber" title="This information has not been verified by OneStop yet">
            Check fees, deadlines and eligibility on the university&apos;s official website before applying.
          </Alert>
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {u.description && (
            <Card className="p-5">
              <h2 className="font-semibold">About</h2>
              <p className="mt-2 whitespace-pre-line text-sm text-muted">{u.description}</p>
            </Card>
          )}
          <Card>
            <CardHeader title="Programmes" description="Add a programme to your application basket to open its form." />
            <ul className="divide-y divide-line">
              {programmes.length === 0 && <li className="px-5 py-6 text-sm text-muted">No programmes listed yet.</li>}
              {programmes.map((p) => {
                const elig = profile && p.rules.length ? evaluateEligibility(p.rules, profile) : null;
                return (
                  <li key={p.id} className="px-5 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="font-medium">{p.name}</p>
                        <p className="text-sm text-muted">
                          {p.degree} · {p.level.toUpperCase()}
                          {p.durationYears ? ` · ${p.durationYears} years` : ""} · Cycle {p.admissionCycle}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                          <span><span className="text-muted">Deadline:</span> {p.deadline ? fmtDate(p.deadline) : "Not verified"}</span>
                          <span><span className="text-muted">University fee:</span> {p.universityFeeInr != null ? `₹${p.universityFeeInr.toLocaleString("en-IN")} (paid to university)` : "Not verified"}</span>
                        </div>
                        {p.eligibilitySummary && <p className="mt-2 text-sm text-muted">{p.eligibilitySummary}</p>}
                        {elig && (
                          <div className="mt-2 space-y-1">
                            <Badge tone={elig.overall === "meets" ? "green" : elig.overall === "does_not_meet" ? "red" : "amber"}>
                              {elig.overall === "meets" ? "You appear to meet the criteria" : elig.overall === "does_not_meet" ? "You may not meet the criteria" : "Eligibility unclear — complete your profile"}
                            </Badge>
                            <ul className="text-xs text-muted">
                              {elig.results.map((r) => (
                                <li key={r.description}>{r.outcome === "meets" ? "✓" : r.outcome === "does_not_meet" ? "✗" : "?"} {r.description}{r.detail ? ` — ${r.detail}` : ""}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      <div className="shrink-0">
                        {p.formAvailable ? (
                          isStudent ? <AddToBasket programmeId={p.id} /> : <Link href={`/login?next=/universities/${u.slug}`} className="text-sm font-medium text-brand-700">Sign in to apply</Link>
                        ) : (
                          <Badge>OneStop form not yet available</Badge>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-semibold">Required documents</h2>
            {documents.length ? (
              <ul className="mt-3 space-y-1.5 text-sm">
                {documents.map((d) => (
                  <li key={d.id} className="flex justify-between gap-2"><span>{categoryLabel(d.category)}</span><span className="text-muted">{d.required ? "Required" : d.notes ?? "Optional"}</span></li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">Not yet listed.</p>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="font-semibold">Official application process</h2>
            <p className="mt-2 whitespace-pre-line text-sm text-muted">{u.officialProcess ?? "Not yet documented."}</p>
            <p className="mt-3 text-xs text-muted">Submission: {u.partnershipStatus === "partner" ? "via authorised integration where available" : "you submit on the official portal; OneStop prepares and tracks it."}</p>
          </Card>
          <Card className="p-5 text-sm">
            <h2 className="font-semibold">Pricing</h2>
            <div className="mt-2 flex justify-between"><span className="text-muted">OneStop service fee</span><span>₹20</span></div>
            <div className="mt-1 flex justify-between"><span className="text-muted">University fee</span><span>Paid separately</span></div>
          </Card>
        </div>
      </div>
    </div>
  );
}
