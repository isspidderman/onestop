import { ButtonLink, Card } from "@/components/ui";

const steps = [
  { n: "1", t: "Build one profile", d: "Personal details, Class 10 and 12 marks, entrance scores and documents — entered once, kept in a private vault." },
  { n: "2", t: "Pick universities", d: "Add programmes to your basket. Each one opens that university's own form, with its own sections and rules." },
  { n: "3", t: "We fill what we know", d: "Your profile auto-fills matching questions. You see exactly what was filled, what's missing and what needs a check." },
  { n: "4", t: "Submit and track", d: "Finish on the official portal with a complete preparation record, then track every application in one place." },
];

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(60rem_30rem_at_70%_-10%,rgba(14,165,183,0.35),transparent)]" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:py-28">
          <div>
            <p className="mb-4 inline-flex rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-brand-100">For Class 12, UG and PG applicants across India</p>
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">One profile.<br />Multiple universities.<br /><span className="text-brand-500">One platform.</span></h1>
            <p className="mt-5 max-w-lg text-lg text-slate-300">Stop retyping the same details into a dozen portals. OneStop recreates each university&apos;s application inside one workspace and fills in what you&apos;ve already told us.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/register" variant="accent" className="px-5 py-2.5">Create your free profile</ButtonLink>
              <ButtonLink href="/universities" variant="secondary" className="px-5 py-2.5">Browse universities</ButtonLink>
            </div>
          </div>
          <Card className="self-center border-white/10 bg-white/5 p-5 text-white shadow-2xl backdrop-blur">
            <p className="text-xs uppercase tracking-wider text-slate-400">Your applications</p>
            {[
              ["B.Tech CSE", "Aravalli Institute of Technology (Demo)", 100, "Awaiting official submission"],
              ["B.Sc. Data Science", "Konkan University (Demo)", 72, "Incomplete · 3 fields missing"],
            ].map(([p, u, pct, st]) => (
              <div key={String(u)} className="mt-4 rounded-lg border border-white/10 bg-navy-900/60 p-4">
                <div className="flex justify-between text-sm"><span className="font-medium">{p}</span><span className="text-slate-400">{pct}%</span></div>
                <p className="text-xs text-slate-400">{u}</p>
                <div className="mt-3 h-1.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} /></div>
                <p className="mt-2 text-xs text-brand-100">{st}</p>
              </div>
            ))}
          </Card>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight">How OneStop works</h2>
        <p className="mt-2 max-w-2xl text-muted">Every university keeps its own form. OneStop keeps your information in one place and maps it into each form — never guessing what it doesn&apos;t know.</p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => (
            <Card key={s.n} className="p-5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">{s.n}</span>
              <h3 className="mt-4 font-semibold">{s.t}</h3>
              <p className="mt-1 text-sm text-muted">{s.d}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-3">
          {[
            ["Honest about submission", "Unless a university has an authorised integration, you submit on its official portal. We prepare everything, link you there, and track the reference you get back."],
            ["Private by default", "Documents live in private encrypted storage with short-lived links. Every view is logged in your access history."],
            ["Always clear what's verified", "University information is labelled verified or unverified, with the date checked. We never claim a partnership that doesn't exist."],
          ].map(([t, d]) => (
            <div key={t}>
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Simple pricing</h2>
            <p className="mt-2 text-muted">Creating a profile, storing documents and browsing universities is free. You pay a flat OneStop service fee only when you finalise an application.</p>
          </div>
          <Card className="p-6">
            <div className="flex items-baseline justify-between border-b border-line pb-4">
              <span className="text-sm text-muted">OneStop platform service fee</span>
              <span className="text-3xl font-semibold">₹20<span className="text-base font-normal text-muted"> / application</span></span>
            </div>
            <div className="flex justify-between pt-4 text-sm">
              <span className="text-muted">University application fee</span>
              <span className="font-medium">Paid separately, directly to the university</span>
            </div>
          </Card>
        </div>
      </section>
    </>
  );
}
