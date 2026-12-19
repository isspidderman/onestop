"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/client";

function Inner() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<{ ok?: boolean; err?: string }>({});
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
      {state.ok ? (
        <div className="mt-6 space-y-4"><Alert tone="green">Password updated. You&apos;ve been signed out on all devices.</Alert><Link href="/login" className="text-sm text-brand-700">Sign in</Link></div>
      ) : (
        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("/api/auth/reset-password", { body: { token, password: new FormData(e.currentTarget).get("password") } });
              setState({ ok: true });
            } catch (er) {
              setState({ err: (er as Error).message });
            }
          }}
        >
          {state.err && <Alert tone="red">{state.err}</Alert>}
          <Field label="New password" htmlFor="password" hint="At least 10 characters with letters and a number."><Input id="password" name="password" type="password" minLength={10} required autoComplete="new-password" /></Field>
          <Button className="w-full">Update password</Button>
        </form>
      )}
    </>
  );
}
export default function Page() {
  return <Suspense><Inner /></Suspense>;
}
