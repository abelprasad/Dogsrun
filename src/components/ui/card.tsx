import type { ElementType, ReactNode } from "react";

interface CardProps {
  /** Element to render: div (default), article, li, aside ... */
  as?: ElementType;
  /** Border colour: the ink outline of a printed tag (default) or rust for urgent items. */
  tone?: "line" | "rust";
  /** Set false when the content brings its own padding (photo cards). */
  padded?: boolean;
  className?: string;
  children?: ReactNode;
}

/** Printed tag: ink outline, offset shadow (sm and up), card colour, square corners. Never tilted: tilt is for the Mission tag and decorative frames. */
export default function Card({
  as: Tag = "div",
  tone = "line",
  padded = true,
  className = "",
  children,
}: CardProps) {
  const border = tone === "rust" ? "border-rust" : "border-ink";
  return (
    <Tag className={`tag-shadow border-2 ${border} bg-card ${padded ? "p-6 sm:p-8" : ""} ${className}`}>
      {children}
    </Tag>
  );
}

const STAT_TILT = [
  "md:rotate-[1.4deg] md:ml-6",
  "md:-rotate-1 md:-ml-2 md:-mt-2",
  "md:rotate-[1.8deg] md:ml-10 md:-mt-2",
];

/** Kraft-spined stat tag. Tilted and slightly overlapped from md up (decorative), straight and stacked below. */
export function StatTag({ big, small, index }: { big: string; small: string; index: number }) {
  return (
    <div
      className={`tag-shadow tag-nohole tag-spine relative border-2 border-ink bg-card py-4 pl-9 pr-6 ${STAT_TILT[index % 3]}`}
    >
      <p className="text-4xl font-black tracking-tight text-green sm:text-5xl">{big}</p>
      <p className="mt-1 text-xs font-bold uppercase tracking-[0.22em] text-ink">{small}</p>
    </div>
  );
}
