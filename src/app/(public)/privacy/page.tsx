export const metadata = { title: "Privacy" };
export default function Privacy() {
  return (
    <article className="prose mx-auto max-w-3xl px-4 py-12 text-sm text-slate-700 sm:px-6">
      <h1 className="text-2xl font-semibold text-ink">Privacy notice (draft)</h1>
      <p className="mt-4">This is a working draft for the MVP and must be reviewed by a qualified lawyer before launch, including against the Digital Personal Data Protection Act, 2023 and its Rules.</p>
      <h2 className="mt-6 font-semibold text-ink">What we collect</h2>
      <p>Account details, the profile you build (personal, guardian, academic, entrance exam and achievement information), documents you upload, application answers, and payment records (we never see card or UPI credentials; the payment gateway handles them).</p>
      <h2 className="mt-6 font-semibold text-ink">Why</h2>
      <p>To prepare your university applications, auto-fill forms you choose to open, process OneStop service fees, and send notifications about your applications.</p>
      <h2 className="mt-6 font-semibold text-ink">Children</h2>
      <p>Applicants under 18 need a parent or guardian&apos;s consent. We do not use children&apos;s data for advertising or behavioural tracking.</p>
      <h2 className="mt-6 font-semibold text-ink">Sharing</h2>
      <p>Your data is shared with a university only when you finalise an application to it and only through an authorised channel, or when you submit it yourself on the official portal.</p>
      <h2 className="mt-6 font-semibold text-ink">Your rights</h2>
      <p>You can access, correct and request erasure of your data, and withdraw consent, by contacting support. Finalised application records are retained as required for dispute resolution and law.</p>
    </article>
  );
}
