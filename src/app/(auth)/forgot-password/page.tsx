"use client";
import Link from "next/link";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/client";

export default function Forgot() {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
      {done ? (
        <div className="mt-6"><Alert tone="blue">If an account exists for that email, we&apos;ve sent a reset link. It expires in 30 minutes.</Alert></div>
      ) : (
        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await api("/api/auth/forgot-password", { body: { email: new FormData(e.currentTarget).get("email") } }).catch(() => null);
            setDone(true);
          }}
        >
          <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" required /></Field>
          <Button className="w-full" disabled={busy}>Send reset link</Button>
        </form>
      )}
      <p className="mt-6 text-sm"><Link href="/login" className="text-brand-700">Back to sign in</Link></p>
    </>
  );
}
