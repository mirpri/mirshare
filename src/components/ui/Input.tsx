import type { CSSProperties, InputHTMLAttributes, ReactNode } from "react";

type Size = "sm" | "md" | "lg";

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "prefix"> {
  prefix?: ReactNode;
  suffix?: ReactNode;
  size?: Size;
  code?: boolean;
  invalid?: boolean;
  wrapperStyle?: CSSProperties;
}

const heights: Record<Size, string> = { sm: "var(--control-sm)", md: "var(--control-md)", lg: "var(--control-lg)" };
const fontSizes: Record<Size, string> = { sm: "var(--text-sm)", md: "var(--text-base)", lg: "var(--text-md)" };

export function Input({
  prefix = null,
  suffix = null,
  size = "md",
  code = false,
  invalid = false,
  disabled = false,
  wrapperStyle = {},
  ...rest
}: InputProps) {
  return (
    <div
      className="mp-input"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        height: heights[size],
        padding: "0 11px",
        background: "var(--surface-card)",
        border: `1px solid ${invalid ? "var(--status-error)" : "var(--border-default)"}`,
        borderRadius: "var(--radius-sm)",
        transition: "var(--transition-base)",
        opacity: disabled ? 0.5 : 1,
        ...wrapperStyle,
      }}
    >
      {prefix && <span style={{ color: "var(--text-muted)", display: "inline-flex" }}>{prefix}</span>}
      <input
        disabled={disabled}
        style={{
          flex: 1,
          minWidth: 0,
          height: "100%",
          border: "none",
          outline: "none",
          background: "transparent",
          color: "var(--text-body)",
          fontFamily: "var(--font-mono)",
          fontSize: fontSizes[size],
          fontWeight: code ? "var(--weight-semibold)" : "var(--weight-regular)",
          letterSpacing: code ? "var(--tracking-widest)" : "normal",
          textAlign: code ? "center" : "left",
          textTransform: code ? "uppercase" : "none",
        }}
        {...rest}
      />
      {suffix && <span style={{ color: "var(--text-muted)", display: "inline-flex" }}>{suffix}</span>}
    </div>
  );
}
