import { Logo } from "@/components/layout/Logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-navy-950 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(40rem_30rem_at_30%_20%,rgba(14,165,183,0.35),transparent)]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-white">
          <p className="text-2xl font-semibold leading-snug">“Enter your marks once. Apply everywhere.”</p>
          <p className="mt-3 max-w-md text-slate-300">Each university keeps its own form. OneStop shows you what was filled from your profile and what still needs you.</p>
        </div>
      </div>
    </div>
  );
}
