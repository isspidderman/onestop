"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { api } from "@/lib/client";

export function NewFormButton({ universities }: { universities: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <Button onClick={() => setOpen(true)}>New form</Button>;
  return (
    <Card className="w-full p-4 sm:w-96">
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        try {
          const r = await api<{ formId: string }>("/api/admin/forms", { body: { universityId: f.get("universityId"), name: f.get("name"), admissionCycle: f.get("cycle"), programmeIds: [] } });
          router.push(`/admin/forms/${r.formId}`);
        } catch (er) { setErr((er as Error).message); }
      }}>
        {err && <Alert tone="red">{err}</Alert>}
        <Field label="University" htmlFor="u"><Select id="u" name="universityId" required>{universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
        <Field label="Form name" htmlFor="n"><Input id="n" name="name" required placeholder="e.g. B.Tech application" /></Field>
        <Field label="Admission cycle" htmlFor="c"><Input id="c" name="cycle" required defaultValue="2027" pattern="20[0-9]{2}" /></Field>
        <div className="flex gap-2"><Button>Create draft</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
      </form>
    </Card>
  );
}
