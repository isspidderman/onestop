"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/client";

export function MfaForm({ enrolled }: { enrolled: boolean }) {
  const router = useRouter();
  const [qr, setQr] = useState<{ qr: string; secret: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (enrolled || started.current) return;
    started.current = true;
    api<{ qr: string; secret: string }>("/api/auth/mfa/setup", { body: {} }).then(setQr).catch((e) => setErr(e.message));
  }, [enrolled]);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api("/api/auth/mfa/verify", { body: { code: new FormData(e.currentTarget).get("code") } });
          router.push("/admin");
          router.refresh();
        } catch (er) {
          setErr((er as Error).message);
        }
      }}
    >
      {err && <Alert tone="red">{err}</Alert>}
      {qr && (
        <div className="rounded-lg border border-line bg-white p-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.qr} alt="Authenticator QR code" className="mx-auto h-44 w-44" />
          <p className="mt-2 break-all font-mono text-xs text-muted">{qr.secret}</p>
        </div>
      )}
      <Field label="6-digit code" htmlFor="code"><Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required /></Field>
      <Button className="w-full">Verify</Button>
    </form>
  );
}
