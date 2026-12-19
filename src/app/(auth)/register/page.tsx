"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/client";

function age(dob: string) {
  if (!dob) return null;
  const d = new Date(dob);
  const n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}

export default function Register() {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dob, setDob] = useState("");
  const minor = (age(dob) ?? 99) < 18;
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setErr(null);
    try {
      await api("/api/auth/register", {
        body: { fullName: f.get("fullName"), email: f.get("email"), password: f.get("password"), dateOfBirth: f.get("dob"), acceptTerms: f.get("terms") === "on", guardianConsent: f.get("guardian") === "on" },
      });
      router.push("/verify-email?sent=1");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create your profile</h1>
      <p className="mt-1 text-sm text-muted">Free. Takes about two minutes to start.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {err && <Alert tone="red">{err}</Alert>}
        <Field label="Full name (as on your Class 10 marksheet)" htmlFor="fullName" required><Input id="fullName" name="fullName" autoComplete="name" required minLength={2} maxLength={100} /></Field>
        <Field label="Email" htmlFor="email" required><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Date of birth" htmlFor="dob" required><Input id="dob" name="dob" type="date" required value={dob} onChange={(e) => setDob(e.target.value)} /></Field>
        <Field label="Password" htmlFor="password" required hint="At least 10 characters with letters and a number."><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} /></Field>
        {minor && (
          <label className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <input type="checkbox" name="guardian" required className="mt-0.5" />
            <span>I am under 18 and my parent or guardian consents to OneStop processing my information to prepare university applications.</span>
          </label>
        )}
        <label className="flex gap-2 text-sm text-muted">
          <input type="checkbox" name="terms" required className="mt-0.5" />
          <span>I agree to the <Link href="/terms" className="text-brand-700 underline">Terms</Link> and <Link href="/privacy" className="text-brand-700 underline">Privacy notice</Link>.</span>
        </label>
        <Button className="w-full" disabled={busy}>{busy ? "Creating…" : "Create profile"}</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">Already have an account? <Link href="/login" className="font-medium text-brand-700">Sign in</Link></p>
    </>
  );
}
