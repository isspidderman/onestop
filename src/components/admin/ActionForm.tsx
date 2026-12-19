"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Alert, Button } from "@/components/ui";
import { api } from "@/lib/client";

/**
 * Generic admin form: collects named inputs, converts with `transform`,
 * sends JSON to `action`, refreshes the page.
 */
export function ActionForm({ action, method = "POST", children, submit, transform, className, confirmText }: { action: string; method?: string; children: ReactNode; submit: string; transform?: (f: Record<string, string>) => unknown; className?: string; confirmText?: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  return (
    <form
      className={className ?? "space-y-3"}
      onSubmit={async (e) => {
        e.preventDefault();
        if (confirmText && !armed) return setArmed(true);
        const raw = Object.fromEntries([...new FormData(e.currentTarget).entries()].map(([k, v]) => [k, String(v)]));
        setBusy(true);
        try {
          await api(action, { method, body: transform ? transform(raw) : raw });
          setMsg({ tone: "green", text: "Done" });
          setArmed(false);
          router.refresh();
        } catch (er) {
          setMsg({ tone: "red", text: (er as Error).message });
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Button disabled={busy} variant={armed ? "danger" : "primary"}>{armed ? confirmText : submit}</Button>
    </form>
  );
}
