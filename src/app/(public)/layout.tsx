import Link from "next/link";
import Image from "next/image";
import TopBar from "@/components/top-bar";
import { getAuthContext } from "@/lib/auth-context";
import { NAV_LINKS } from "@/lib/navigation";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const { user, org, isAdmin } = await getAuthContext();
  return (
    <div className="theme-cream flex flex-1 flex-col bg-cream bg-grain text-ink">
      <TopBar signedIn={Boolean(user)} orgType={org?.type ?? null} isAdmin={isAdmin} identity={org?.name ?? user?.email ?? null} />
      <div className="flex-1">{children}</div>
      <footer className="on-dark border-t-4 border-amber-text bg-ink bg-paws px-5 py-10 sm:px-8 sm:py-12">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col items-center justify-between gap-8 text-sm text-deep-text md:flex-row">
            <div className="flex items-center gap-2">
              <Image
                src="/logo.png"
                alt="DOGSRUN logo"
                width={36}
                height={36}
                unoptimized
              />
              <div>
                <span className="block text-sm font-semibold uppercase tracking-wider text-cream">DOGSRUN</span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber">Loyalty Repaid</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
              {NAV_LINKS.map((link) => (
                <Link key={link.href} href={link.href} className="py-2 text-sm font-medium text-deep-text transition-colors hover:text-amber">{link.footerLabel}</Link>
              ))}
            </div>
            <div className="flex flex-col items-center gap-1 text-xs font-medium text-deep-text">
              <div className="flex gap-4">
                <Link href="/privacy" className="py-2 transition-colors hover:text-amber">Privacy</Link>
                <Link href="/terms" className="py-2 transition-colors hover:text-amber">Terms</Link>
              </div>
              <span>&copy; {new Date().getFullYear()} DOGSRUN | 501(c)(3) nonprofit</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
