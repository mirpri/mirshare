import type { CSSProperties, ReactNode } from "react";

interface FieldProps {
  label?: ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}

export function Field({ label, htmlFor, required = false, hint, error, children, style = {} }: FieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px", ...style }}>
      {label && (
        <label
          htmlFor={htmlFor}
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "var(--text-base)",
            fontWeight: "var(--weight-medium)",
            color: "var(--text-body)",
          }}
        >
          {label}
          {required && <span style={{ color: "var(--status-error)", marginLeft: 4 }}>*</span>}
        </label>
      )}
      {children}
      {(error || hint) && (
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "var(--text-xs)",
            color: error ? "var(--status-error)" : "var(--text-muted)",
          }}
        >
          {error || hint}
        </span>
      )}
    </div>
  );
}
