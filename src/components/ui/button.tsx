import Link from "next/link";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "link";
export type ButtonSize = "md" | "sm";

const sizes: Record<ButtonSize, string> = {
  md: "px-6 py-3 text-sm",
  sm: "px-4 py-2 text-xs",
};

const solidBase = (size: ButtonSize) =>
  `inline-flex items-center justify-center ${sizes[size]} font-black uppercase tracking-[0.16em] transition disabled:cursor-not-allowed disabled:opacity-50`;

const variantClasses: Record<ButtonVariant, (size: ButtonSize) => string> = {
  primary: (size) => `${solidBase(size)} btn-shadow bg-amber text-on-amber hover:brightness-95`,
  secondary: (size) =>
    `${solidBase(size)} btn-shadow border-2 border-ink bg-card text-ink hover:bg-ink hover:text-amber`,
  danger: (size) => `${solidBase(size)} btn-shadow bg-rust text-white hover:brightness-95`,
  // Text link in the accent colour. Ignores `size`: callers set text size/weight via className.
  link: () => "inline-flex min-h-11 items-center text-link underline underline-offset-4 transition hover:text-ink-strong disabled:opacity-50",
};

type ButtonAsButton = ButtonHTMLAttributes<HTMLButtonElement> & {
  href?: undefined;
};
type ButtonAsLink = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
};

export type ButtonProps = (ButtonAsButton | ButtonAsLink) & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: ReactNode;
};

export default function Button(props: ButtonProps) {
  const { variant = "primary", size = "md", className, children, ...rest } = props;
  const classes = `${variantClasses[variant](size)}${className ? ` ${className}` : ""}`;

  if ("href" in props && props.href) {
    const { href, ...anchorProps } = rest as ButtonAsLink;
    return (
      <Link href={href} className={classes} {...anchorProps}>
        {children}
      </Link>
    );
  }
  return (
    <button className={classes} {...(rest as ButtonAsButton)}>
      {children}
    </button>
  );
}
