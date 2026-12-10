import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  /** "overview" is the larger dashboard-home header; "default" is used by sub-pages. */
  variant?: "default" | "overview";
}

// Cream band with a green rule, the same structure as a public Section header. No grain: dashboards stay flat.
const STYLES = {
  default: {
    shell: "border-b-2 border-green bg-band px-5 py-10 sm:px-8 lg:px-12",
    title: "text-4xl font-black tracking-tight text-green md:text-5xl",
  },
  overview: {
    shell: "border-b-2 border-green bg-band px-5 py-14 sm:px-8 lg:px-12",
    title: "text-4xl font-black leading-tight tracking-tight text-green sm:text-5xl",
  },
} as const;

const EYEBROW = "mb-3 text-[11px] font-black uppercase tracking-[0.3em] text-green";

// The dashboard header (eyebrow + title + sub) shared across pages.
export default function PageHeader({
  eyebrow,
  title,
  sub,
  actions,
  variant = "default",
}: PageHeaderProps) {
  const styles = STYLES[variant];
  const inner = actions
    ? "max-w-7xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-4"
    : "max-w-7xl mx-auto";
  return (
    <header className={styles.shell}>
      <div className={inner}>
        <div>
          {eyebrow ? <p className={EYEBROW}>{eyebrow}</p> : null}
          <h1 className={styles.title}>{title}</h1>
          {sub ? <p className="mt-2 text-sm font-medium text-ink sm:text-base">{sub}</p> : null}
        </div>
        {actions}
      </div>
    </header>
  );
}
