import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/auth/rbac";
import { ButtonLink } from "@/components/ui";
import { Logo } from "./Logo";

export async function PublicShell({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  const home = s ? (s.user.roles.some((r) => isAdminRole(r.key)) ? "/admin" : "/dashboard") : null;
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Logo />
            <nav className="hidden gap-6 text-sm text-muted md:flex">
              <Link href="/universities" className="hover:text-ink">Universities</Link>
              <Link href="/#how" className="hover:text-ink">How it works</Link>
              <Link href="/#pricing" className="hover:text-ink">Pricing</Link>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            {home ? (
              <ButtonLink href={home}>Go to dashboard</ButtonLink>
            ) : (
              <>
                <ButtonLink href="/login" variant="ghost">Sign in</ButtonLink>
                <ButtonLink href="/register">Create profile</ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm text-muted sm:grid-cols-3 sm:px-6">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs">One profile. Multiple universities. One platform.</p>
          </div>
          <div className="space-y-2">
            <p className="font-medium text-ink">Product</p>
            <Link href="/universities" className="block hover:text-ink">University directory</Link>
            <Link href="/#pricing" className="block hover:text-ink">Pricing</Link>
          </div>
          <div className="space-y-2">
            <p className="font-medium text-ink">Trust</p>
            <Link href="/privacy" className="block hover:text-ink">Privacy</Link>
            <Link href="/terms" className="block hover:text-ink">Terms</Link>
            <p className="text-xs">OneStop is not affiliated with listed universities unless marked “Partner”.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
