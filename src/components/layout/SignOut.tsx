"use client";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function SignOut() {
  const router = useRouter();
  return (
    <button
      className="mt-1 text-sm font-medium text-ink hover:text-brand-700"
      onClick={async () => {
        await api("/api/auth/logout", { body: {} }).catch(() => null);
        router.push("/login");
        router.refresh();
      }}
    >
      Sign out
    </button>
  );
}
