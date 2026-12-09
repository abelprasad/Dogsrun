import type { ElementType, ReactNode } from "react";

interface CardProps {
  /** Element to render: div (default), article, li, aside ... */
  as?: ElementType;
  /** Border colour: the neutral line (default) or rust for urgent items. */
  tone?: "line" | "rust";
  /** Set false when the content brings its own padding (photo cards). */
  padded?: boolean;
  className?: string;
  children?: ReactNode;
}

/** Bordered card on the card colour, square corners. Groups related content on a Section. */
export default function Card({
  as: Tag = "div",
  tone = "line",
  padded = true,
  className = "",
  children,
}: CardProps) {
  const border = tone === "rust" ? "border-rust" : "border-line";
  return (
    <Tag className={`border-2 ${border} bg-card ${padded ? "p-6 sm:p-8" : ""} ${className}`}>
      {children}
    </Tag>
  );
}
