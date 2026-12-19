import Link from "next/link";

export function Logo({ href = "/", light = false }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2" aria-label="OneStop home">
      <span className={`grid h-8 w-8 place-items-center rounded-lg ${light ? "bg-white text-navy-900" : "bg-navy-900 text-white"}`}>
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 8v8M8 12h8" className="text-brand-500" stroke="#22d3ee" />
        </svg>
      </span>
      <span className={`text-[17px] font-semibold tracking-tight ${light ? "text-white" : "text-ink"}`}>OneStop</span>
    </Link>
  );
}
