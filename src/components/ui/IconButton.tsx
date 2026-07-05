import type { ButtonHTMLAttributes, ReactNode } from "react";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  size?: number;
  title?: string;
  active?: boolean;
}

export function IconButton({
  children,
  size = 30,
  title,
  active = false,
  disabled = false,
  style = {},
  ...rest
}: IconButtonProps) {
  return (
    <button
      className="mp-iconbtn"
      title={title}
      aria-label={title}
      disabled={disabled}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        padding: 0,
        color: active ? "var(--accent)" : "var(--text-muted)",
        background: active ? "var(--surface-hover)" : "transparent",
        border: "none",
        borderRadius: "var(--radius-sm)",
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "var(--transition-base)",
        opacity: disabled ? 0.4 : 1,
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
