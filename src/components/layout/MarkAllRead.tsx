"use client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { api } from "@/lib/client";
export function MarkAllRead() {
  const router = useRouter();
  return <Button variant="secondary" onClick={async () => { await api("/api/notifications/read", { body: {} }); router.refresh(); }}>Mark all read</Button>;
}
