import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title?: ReactNode;
  extra?: ReactNode;
  hoverable?: boolean;
  padding?: string;
}

export function Card({
  title,
  extra,
  hoverable = false,
  padding = "var(--space-6)",
  children,
  style = {},
  className,
  ...rest
}: CardProps) {
  const cardStyle: CSSProperties = {
    background: "var(--surface-card)",
    border: "1px solid var(--border-default)",
    borderRadius: "var(--radius-sm)",
    boxShadow: "var(--shadow-sm)",
    color: "var(--text-body)",
    fontFamily: "var(--font-mono)",
    transition: "var(--transition-base)",
    overflow: "hidden",
    ...style,
  };

  return (
    <div
      className={`mp-card${hoverable ? " mp-card--hover" : ""}${className ? ` ${className}` : ""}`}
      style={cardStyle}
      {...rest}
    >
      {(title || extra) && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            padding: `var(--space-4) ${padding}`,
            borderBottom: "1px solid var(--border-default)",
          }}
        >
          <span style={{ fontSize: "var(--text-md)", fontWeight: "var(--weight-semibold)" }}>{title}</span>
          {extra}
        </div>
      )}
      <div style={{ padding }}>{children}</div>
    </div>
  );
}
