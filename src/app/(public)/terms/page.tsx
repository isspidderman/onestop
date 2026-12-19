export const metadata = { title: "Terms" };
export default function Terms() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 text-sm text-slate-700 sm:px-6">
      <h1 className="text-2xl font-semibold text-ink">Terms of service (draft)</h1>
      <ul className="mt-4 list-disc space-y-2 pl-5">
        <li>OneStop helps you prepare applications. Unless a university is marked as an integrated partner, completing a form on OneStop is not an official submission; you must submit on the university&apos;s official portal.</li>
        <li>The OneStop service fee (₹20 per application) is separate from any university application fee, which you pay directly to the university.</li>
        <li>University information marked &quot;unverified&quot; may be incomplete or out of date. Always confirm on the official website.</li>
        <li>You are responsible for the accuracy of the information you provide.</li>
      </ul>
      <p className="mt-6 text-xs text-muted">Draft for MVP. Requires legal review before launch.</p>
    </article>
  );
}
