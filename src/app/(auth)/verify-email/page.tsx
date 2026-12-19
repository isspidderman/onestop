"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { api } from "@/lib/client";

function Inner() {
  const sp = useSearchParams();
  const router = useRouter();
  const token = sp.get("token");
  const [state, setState] = useState<"idle" | "ok" | "error" | "sent">(sp.get("sent") ? "sent" : "idle");
  const [msg, setMsg] = useState("");
  const ran = useRef(false);
  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    api("/api/auth/verify-email", { body: { token } })
      .then(() => {
        setState("ok");
        setTimeout(() => router.push("/dashboard"), 1200);
      })
      .catch((e) => {
        setState("error");
        setMsg(e.message);
      });
  }, [token, router]);
  async function resend() {
    try {
      await api("/api/auth/resend-verification", { body: {} });
      setState("sent");
    } catch (e) {
      setMsg((e as Error).message);
      setState("error");
    }
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Verify your email</h1>
      <div className="mt-6 space-y-4">
        {state === "ok" && <Alert tone="green" title="Email verified">Taking you to your dashboard…</Alert>}
        {state === "error" && <Alert tone="red">{msg}</Alert>}
        {state === "sent" && <Alert tone="blue" title="Check your inbox">We sent a verification link. It expires in 24 hours.</Alert>}
        {token && state === "idle" && <p className="text-sm text-muted">Verifying…</p>}
        {!token && <p className="text-sm text-muted">You need to verify your email before starting applications.</p>}
        {state !== "ok" && <Button variant="secondary" onClick={resend}>Resend verification email</Button>}
        <p className="text-sm"><Link href="/login" className="text-brand-700">Back to sign in</Link></p>
      </div>
    </>
  );
}
export default function Page() {
  return <Suspense><Inner /></Suspense>;
}
