import type { ReactNode } from "react";
import type { DogStatus } from "@/lib/dog-status";

// Status color recipes (same palette as the former status-badge).
type RiskVariant = "pastDue" | "critical" | "atRisk";

const statusColors: Record<DogStatus | RiskVariant, string> = {
  available: "bg-card-alt text-green border border-green",
  placed: "bg-card-alt text-green border border-green",
  adopted: "bg-card-alt text-green border border-green",
  urgent: "bg-card-alt text-rust border border-rust",
  pending: "bg-card-alt text-ink border border-amber-text",
  rescue_requested: "bg-ink text-amber border border-amber",
  deceased: "bg-card-alt text-muted border border-line/40",
  transferred: "bg-card-alt text-muted border border-line/40",
  pastDue: "bg-rust text-white font-black",
  critical: "bg-card-alt text-rust border border-rust font-black",
  atRisk: "bg-ink text-amber border border-amber font-black",
};

export type BadgeVariant = DogStatus | RiskVariant | "eyebrow";

const base =
  "inline-flex items-center px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider";

// The bordered gold eyebrow strip used on public page heroes.
const eyebrowClasses =
  "inline-flex items-center gap-3 border-y border-amber-text py-3 text-[11px] font-bold uppercase tracking-[0.28em] text-amber-text";

interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}

export default function Badge({ variant = "available", className, children }: BadgeProps) {
  const classes =
    variant === "eyebrow"
      ? eyebrowClasses
      : `${base} ${statusColors[variant]}`;
  return <span className={className ? `${classes} ${className}` : classes}>{children}</span>;
}
