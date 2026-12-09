import Link from "next/link";
import Image from "next/image";
import { dashboardPathFor, getAuthContext } from "@/lib/auth-context";

import { NAV_LINKS } from "@/lib/navigation";
import MobileNav from "@/components/mobile-nav";

export default async function Navbar() {
  const { user, org, isAdmin } = await getAuthContext();
  const signedInHref = dashboardPathFor(org, isAdmin);
  const signedInLabel = isAdmin && !org ? "Admin" : "Dashboard";

  return (
    <nav className="on-dark sticky top-0 z-50 border-b-2 border-amber-text bg-ink">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-4 sm:gap-8">
          <Link href="/" className="flex shrink-0 items-center gap-2 group">
            <Image
              src="/logo.png"
              alt="DOGSRUN logo"
              width={36}
              height={36}
              unoptimized
            />
            <div>
              <span className="font-semibold tracking-wider text-cream text-sm block">DOGSRUN</span>
              <span className="hidden whitespace-nowrap text-[10px] font-bold text-amber uppercase tracking-widest sm:block">Loyalty Repaid</span>
            </div>
          </Link>
          <div className="hidden md:flex items-center gap-6">
            {NAV_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="py-2 text-sm font-medium text-deep-text hover:text-amber transition-colors">{link.label}</Link>
            ))}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3 sm:gap-6">
          <MobileNav />
          {user ? (
            <Link
              href={signedInHref}
              className="bg-amber text-on-amber border-2 border-amber-text px-3 sm:px-4 py-2 font-black uppercase tracking-wider text-sm hover:brightness-95 transition"
            >
              {signedInLabel}
            </Link>
          ) : (
            <>
              <Link href="/auth/login" className="py-2 text-sm font-medium text-deep-text hover:text-amber transition-colors">
                Login
              </Link>
              <Link href="/register" className="bg-amber text-on-amber border-2 border-amber-text px-3 sm:px-4 py-2 font-black uppercase tracking-wider text-sm hover:brightness-95 transition">
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
