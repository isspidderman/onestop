"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/client";

export function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ next: string }>("/api/auth/login", { body: { email: f.get("email"), password: f.get("password") } });
      const next = sp.get("next");
      const safe = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") && !r.next.startsWith("/admin") ? next : r.next;
      router.push(safe);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">Sign in to continue your applications.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {err && <Alert tone="red">{err}</Alert>}
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
        <div className="flex justify-end text-sm"><Link href="/forgot-password" className="text-brand-700 hover:underline">Forgot password?</Link></div>
        <Button className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">New to OneStop? <Link href="/register" className="font-medium text-brand-700">Create a profile</Link></p>
    </>
  );
}
