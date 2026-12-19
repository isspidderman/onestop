"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import { api } from "@/lib/client";
export function SupportForm() {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const f = new FormData(form);
      try {
        await api("/api/support", { body: { subject: f.get("subject"), message: f.get("message") } });
        setMsg({ tone: "green", text: "Sent. We'll reply here and by email." });
        form.reset();
        router.refresh();
      } catch (er) { setMsg({ tone: "red", text: (er as Error).message }); }
    }}>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Field label="Subject" htmlFor="subject"><Input id="subject" name="subject" required minLength={3} maxLength={150} /></Field>
      <Field label="Message" htmlFor="message"><Textarea id="message" name="message" required minLength={5} maxLength={5000} /></Field>
      <Button>Send</Button>
    </form>
  );
}
