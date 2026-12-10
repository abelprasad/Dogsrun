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
