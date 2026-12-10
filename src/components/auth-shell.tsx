import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { NETWORK_STATS } from "@/lib/site-content";
import { inputClass, labelClass } from "@/components/ui/field";

interface AuthShellProps {
  image: string;
  imageAlt: string;
  eyebrow: string;
  headline: ReactNode;
  copy: string;
  urgentNote?: string;
  children: ReactNode;
}

// Auth pages use the shared field styles (src/components/ui/field.ts); the old names stay so the pages keep their imports.
export const authInputClass = inputClass;
export const authLabelClass = labelClass;
export const authErrorClass =
  "border-2 border-rust bg-card-alt p-4 text-sm font-bold text-rust mb-6";

const networkStats = [...NETWORK_STATS].reverse();

// Split layout for auth pages: a green mission panel (photo block, headline, stats) beside a cream form panel.
// Collapses to a compact banner + form on mobile. No text sits on the photo, and the form side has no texture.
export default function AuthShell({
  image,
  imageAlt,
  eyebrow,
  headline,
  copy,
  urgentNote,
  children,
}: AuthShellProps) {
  return (
    <div className="theme-cream flex min-h-screen flex-col bg-cream bg-grain text-ink lg:flex-row">
      {/* ── Mission panel ── */}
      <aside className="on-dark flex flex-col border-b-4 border-amber-text bg-ink bg-paws paws-md-dark text-deep-text lg:min-h-screen lg:w-[52%] lg:border-b-0 lg:border-r-4">
        <div className="relative h-44 shrink-0 sm:h-56 lg:h-[34vh]">
          <Image
            src={image}
            alt={imageAlt}
            fill
            className="object-cover object-center"
            sizes="(min-width: 1024px) 52vw, 100vw"
            unoptimized
            priority
          />
        </div>

        <div className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-10 lg:px-14 lg:py-14">
          <div className="mb-5 flex items-center gap-3 text-[11px] font-black uppercase tracking-[0.3em] text-amber">
            <span className="animate-pulse-dot h-2.5 w-2.5 rounded-full bg-rust" />
            {eyebrow}
          </div>
          <h1 className="text-[clamp(2.4rem,5vw,4.75rem)] font-black uppercase leading-[0.9] tracking-tight">
            {headline}
          </h1>
          <p className="mt-6 max-w-md text-base font-medium leading-7 text-deep-text sm:text-lg">
            {copy}
          </p>
          <div className="mt-8 flex flex-wrap gap-x-10 gap-y-4">
            {networkStats.map(([big, small]) => (
              <div key={small}>
                <p className="text-3xl font-black tracking-tight text-amber lg:text-4xl">
                  {big}
                </p>
                <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.22em] text-deep-text">
                  {small}
                </p>
              </div>
            ))}
          </div>
          {urgentNote && (
            <p className="mt-8 inline-block self-start border-2 border-amber px-3 py-2 text-[11px] font-bold uppercase tracking-[0.22em] text-amber">
              {urgentNote}
            </p>
          )}
        </div>
      </aside>

      {/* ── Form panel ── */}
      <main className="flex flex-1 flex-col justify-center px-6 py-12 sm:px-10 lg:px-14">
        <div className="mx-auto w-full max-w-md">
          <Link
            href="/"
            className="mb-10 inline-flex min-h-11 items-center text-xs font-black uppercase tracking-[0.3em] text-green underline underline-offset-4 transition hover:text-ink-strong"
          >
            DOGSRUN
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
