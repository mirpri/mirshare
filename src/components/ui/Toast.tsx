import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CheckCircle2, XCircle, Info } from "lucide-react";

type Tone = "neutral" | "success" | "error";

interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
}

interface ToastContextValue {
  toast: (message: string, tone?: Tone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const ICONS: Record<Tone, ReactNode> = {
  neutral: <Info size={16} />,
  success: <CheckCircle2 size={16} />,
  error: <XCircle size={16} />,
};

const COLORS: Record<Tone, string> = {
  neutral: "var(--text-muted)",
  success: "var(--status-success)",
  error: "var(--status-error)",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const toast = useCallback((message: string, tone: Tone = "neutral") => {
    const id = nextId.current++;
    setItems((cur) => [...cur, { id, message, tone }]);
    setTimeout(() => {
      setItems((cur) => cur.filter((t) => t.id !== id));
    }, 2500);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        style={{
          position: "fixed",
          bottom: "var(--space-4)",
          right: "var(--space-4)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-2)",
          zIndex: 2000,
        }}
      >
        {items.map((t) => (
          <div
            key={t.id}
            className="mp-toast"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "var(--surface-card)",
              border: "1px solid var(--border-default)",
              borderRadius: "var(--radius-sm)",
              boxShadow: "var(--shadow-menu)",
              padding: "var(--space-3) var(--space-4)",
              fontFamily: "var(--font-mono)",
              fontSize: "var(--text-sm)",
              color: COLORS[t.tone],
            }}
          >
            {ICONS[t.tone]}
            <span style={{ color: "var(--text-body)" }}>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx.toast;
}
