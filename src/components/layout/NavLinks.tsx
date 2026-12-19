"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export interface NavItem {
  href: string;
  label: string;
  count?: number;
  exact?: boolean;
}

export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0">
      {items.map((i) => {
        const active = i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/");
        return (
          <Link key={i.href} href={i.href} className={cn("flex shrink-0 items-center justify-between rounded-lg px-3 py-2 text-sm", active ? "bg-slate-100 font-medium text-ink" : "text-muted hover:bg-slate-50 hover:text-ink")}>
            {i.label}
            {!!i.count && <span className="ml-2 rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold text-white">{i.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
