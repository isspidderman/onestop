import { Logo } from "./Logo";
import { NavLinks, type NavItem } from "./NavLinks";
import { SignOut } from "./SignOut";

export function AppShell({ nav, user, badge, children, homeHref }: { nav: NavItem[]; user: string; badge?: string; children: React.ReactNode; homeHref: string }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="no-print border-b border-line bg-white lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
        <div className="flex h-16 items-center justify-between px-5">
          <Logo href={homeHref} />
          {badge && <span className="rounded bg-navy-900 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">{badge}</span>}
        </div>
        <NavLinks items={nav} />
        <div className="hidden border-t border-line px-5 py-4 lg:absolute lg:bottom-0 lg:block lg:w-full">
          <p className="truncate text-xs text-muted">{user}</p>
          <SignOut />
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
        <div className="mt-10 border-t border-line pt-4 lg:hidden">
          <p className="text-xs text-muted">{user}</p>
          <SignOut />
        </div>
      </main>
    </div>
  );
}
