import { useEffect } from "react";
import type { MouseEvent, ReactNode } from "react";
import { Button } from "./Button";

interface ModalProps {
  open?: boolean;
  title?: ReactNode;
  children: ReactNode;
  okText?: string;
  cancelText?: string;
  onOk?: () => void;
  onCancel?: () => void;
  confirmLoading?: boolean;
  width?: number;
  footer?: ReactNode;
  danger?: boolean;
}

export function Modal({
  open = true,
  title,
  children,
  okText = "OK",
  cancelText = "Cancel",
  onOk,
  onCancel,
  confirmLoading = false,
  width = 460,
  footer,
  danger = false,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onCancel?.();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onCancel]);

  if (!open) return null;

  function stop(e: MouseEvent) {
    e.stopPropagation();
  }

  return (
    <div
      className="mp-scrim"
      onClick={onCancel}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(26,27,38,0.45)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "10vh",
        zIndex: 1000,
      }}
    >
      <div
        className="mp-dialog"
        onClick={stop}
        style={{
          width: "100%",
          maxWidth: width,
          margin: "0 var(--space-4)",
          background: "var(--surface-card)",
          border: "1px solid var(--border-default)",
          borderRadius: "var(--radius-sm)",
          boxShadow: "var(--shadow-menu)",
          fontFamily: "var(--font-mono)",
          color: "var(--text-body)",
          overflow: "hidden",
        }}
      >
        {title && (
          <div
            style={{
              padding: "var(--space-4) var(--space-6)",
              fontSize: "var(--text-md)",
              fontWeight: "var(--weight-semibold)",
              borderBottom: "1px solid var(--border-default)",
            }}
          >
            {title}
          </div>
        )}
        <div style={{ padding: "var(--space-6)" }}>{children}</div>
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "var(--space-2)",
            padding: "var(--space-4) var(--space-6)",
            borderTop: "1px solid var(--border-default)",
          }}
        >
          {footer !== undefined ? (
            footer
          ) : (
            <>
              <Button variant="default" onClick={onCancel}>
                {cancelText}
              </Button>
              <Button variant="primary" danger={danger} loading={confirmLoading} onClick={onOk}>
                {okText}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
