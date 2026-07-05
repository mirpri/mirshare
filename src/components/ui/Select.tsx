import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";

type Size = "sm" | "md";

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  size?: Size;
}

const heights: Record<Size, string> = { sm: "var(--control-sm)", md: "var(--control-md)" };
const fontSizes: Record<Size, string> = { sm: "var(--text-sm)", md: "var(--text-base)" };

export function Select({ size = "md", disabled = false, style = {}, children, ...rest }: SelectProps) {
  return (
    <div className="mp-select" style={{ position: "relative", display: "inline-flex", width: style.width ?? "100%" }}>
      <select
        disabled={disabled}
        style={{
          width: "100%",
          height: heights[size],
          padding: "0 30px 0 11px",
          appearance: "none",
          background: "var(--surface-card)",
          border: "1px solid var(--border-default)",
          borderRadius: "var(--radius-sm)",
          color: "var(--text-body)",
          fontFamily: "var(--font-mono)",
          fontSize: fontSizes[size],
          cursor: disabled ? "not-allowed" : "pointer",
          transition: "var(--transition-base)",
          opacity: disabled ? 0.5 : 1,
          ...style,
        }}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        style={{
          position: "absolute",
          right: 10,
          top: "50%",
          transform: "translateY(-50%)",
          pointerEvents: "none",
          color: "var(--text-muted)",
        }}
      />
    </div>
  );
}
