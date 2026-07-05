import type { CSSProperties, ReactNode } from "react";

type Tone = "neutral" | "info" | "success" | "warning" | "error";
type Size = "sm" | "md";

interface BadgeProps {
  children: ReactNode;
  tone?: Tone;
  size?: Size;
  dot?: boolean;
  style?: CSSProperties;
}

const TONES: Record<Tone, { c: string; bg: string }> = {
  neutral: { c: "var(--text-muted)", bg: "var(--surface-hover)" },
  info: { c: "var(--status-info)", bg: "rgba(125,207,255,0.14)" },
  success: { c: "var(--status-success)", bg: "rgba(158,206,106,0.16)" },
  warning: { c: "var(--status-warning)", bg: "rgba(224,175,104,0.16)" },
  error: { c: "var(--status-error)", bg: "rgba(247,118,142,0.16)" },
};

const SIZES: Record<Size, CSSProperties> = {
  sm: { padding: "1px 6px", fontSize: "10px", letterSpacing: "0.06em" },
  md: { padding: "2px 8px", fontSize: "var(--text-xs)", letterSpacing: "var(--tracking-wide)" },
};

export function Badge({ children, tone = "neutral", size = "md", dot = false, style = {} }: BadgeProps) {
  const t = TONES[tone];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        borderRadius: "var(--radius-sm)",
        background: t.bg,
        color: t.c,
        fontFamily: "var(--font-mono)",
        fontWeight: "var(--weight-semibold)",
        textTransform: "uppercase",
        lineHeight: 1.6,
        whiteSpace: "nowrap",
        ...SIZES[size],
        ...style,
      }}
    >
      {dot && <span style={{ width: 6, height: 6, borderRadius: "50%", background: t.c }} />}
      {children}
    </span>
  );
}
