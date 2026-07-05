import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

type Variant = "primary" | "default" | "dashed" | "text" | "link";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  danger?: boolean;
  loading?: boolean;
  icon?: ReactNode;
}

const heights: Record<Size, string> = { sm: "var(--control-sm)", md: "var(--control-md)", lg: "var(--control-lg)" };
const pads: Record<Size, string> = { sm: "0 10px", md: "0 16px", lg: "0 20px" };
const fontSizes: Record<Size, string> = { sm: "var(--text-sm)", md: "var(--text-base)", lg: "var(--text-md)" };

export function Button({
  children,
  variant = "default",
  size = "md",
  block = false,
  danger = false,
  loading = false,
  disabled = false,
  icon = null,
  style = {},
  className,
  ...rest
}: ButtonProps) {
  const base: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    height: heights[size],
    padding: pads[size],
    width: block ? "100%" : "auto",
    fontFamily: "var(--font-mono)",
    fontSize: fontSizes[size],
    fontWeight: "var(--weight-medium)",
    lineHeight: 1,
    borderRadius: "var(--radius-sm)",
    border: "1px solid transparent",
    cursor: disabled || loading ? "not-allowed" : "pointer",
    transition: "var(--transition-base)",
    whiteSpace: "nowrap",
    userSelect: "none",
    opacity: disabled ? 0.5 : 1,
  };

  const accent = danger ? "var(--status-error)" : "var(--accent)";

  const variants: Record<Variant, CSSProperties> = {
    primary: {
      background: accent,
      color: danger ? "#fff" : "var(--text-on-primary)",
      borderColor: accent,
      boxShadow: "var(--shadow-sm)",
    },
    default: {
      background: "var(--surface-card)",
      color: danger ? "var(--status-error)" : "var(--text-body)",
      borderColor: danger ? "var(--status-error)" : "var(--border-default)",
    },
    dashed: {
      background: "transparent",
      color: "var(--text-body)",
      borderColor: "var(--border-default)",
      borderStyle: "dashed",
    },
    text: {
      background: "transparent",
      color: danger ? "var(--status-error)" : "var(--text-body)",
      borderColor: "transparent",
    },
    link: {
      background: "transparent",
      color: danger ? "var(--status-error)" : "var(--accent)",
      borderColor: "transparent",
      padding: "0 4px",
      height: "auto",
    },
  };

  return (
    <button
      className={`mp-btn mp-btn--${variant}${className ? ` ${className}` : ""}`}
      disabled={disabled || loading}
      style={{ ...base, ...variants[variant], ...style }}
      {...rest}
    >
      {loading && <span className="mp-btn__spin" aria-hidden="true" />}
      {!loading && icon}
      {children}
    </button>
  );
}
