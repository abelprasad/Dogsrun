import type { ReactNode } from "react";

interface SectionProps {
  /** Surface: the page cream, or the darker band. Alternate them down a page. */
  tone?: "page" | "band";
  /** Small uppercase label. With no `heading` it is rendered as the section's h2. */
  label?: ReactNode;
  /** Clear heading under the label (h2, or h1 with level={1}). */
  heading?: ReactNode;
  level?: 1 | 2;
  /** Label colour: amber (default) or rust for urgent sections. */
  accent?: "amber" | "rust";
  /** Right-hand slot in the header row (a link, a short note). */
  aside?: ReactNode;
  /** First band under the navbar: no line above it. */
  first?: boolean;
  /** Tighter vertical padding, for strips such as filters and pagination. */
  compact?: boolean;
  id?: string;
  className?: string;
  children?: ReactNode;
}

const TONE = { page: "bg-cream", band: "bg-band" } as const;
const ACCENT = { amber: "text-amber-text", rust: "text-rust" } as const;

/**
 * Full-width band with a line above it, generous padding and an optional label + heading.
 * Public pages only; alternate tone="page" and tone="band" so each block reads as its own section.
 */
export default function Section({
  tone = "page",
  label,
  heading,
  level = 2,
  accent = "amber",
  aside,
  first = false,
  compact = false,
  id,
  className = "",
  children,
}: SectionProps) {
  const Heading = level === 1 ? "h1" : "h2";
  const labelClass = `text-[11px] font-black uppercase tracking-[0.3em] ${ACCENT[accent]}`;
  const pad = compact ? "py-6 sm:py-8" : "py-10 sm:py-16 lg:py-20";
  const hasHeader = Boolean(label || heading);

  return (
    <section id={id} className={`${first ? "" : "border-t-2 border-line"} px-5 sm:px-10 lg:px-16 ${pad} ${TONE[tone]} ${className}`}>
      <div className="mx-auto max-w-7xl">
        {hasHeader && (
          <div className={`flex flex-wrap items-end justify-between gap-x-8 gap-y-4 ${compact ? "mb-5" : "mb-8 sm:mb-12"}`}>
            <div>
              {heading ? (
                <>
                  {label && <p className={`flex items-center gap-3 ${labelClass}`}>{label}</p>}
                  <Heading className="mt-3 text-[clamp(1.75rem,4.5vw,3.5rem)] font-black uppercase leading-[0.95] tracking-tight text-ink-strong">
                    {heading}
                  </Heading>
                </>
              ) : (
                <Heading className={`flex items-center gap-3 ${labelClass}`}>{label}</Heading>
              )}
            </div>
            {aside}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}
