import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { UserProfile } from "../../shared/types";

const APP_ID = import.meta.env.VITE_MIRPASS_APP_ID;
const STORAGE_KEY = `mirpass_${APP_ID}`;

interface StoredAuth {
  access_token: string;
  expires_at?: number;
  user_info?: { preferred_username?: string; avatar_url?: string };
}

// Read a currently-valid token from the widget's localStorage entry.
export function readToken(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as StoredAuth;
    if (data.expires_at && Date.now() >= data.expires_at) return null;
    return data.access_token || null;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  appId: string;
  token: string | null;
  user: UserProfile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => readToken());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(!!readToken());
  const scriptInjected = useRef(false);

  // Inject the mirpass widget script once, AFTER the first commit so that the
  // <div id="mirpass"> container in the header (Layout) already exists. This
  // effect runs after child effects/commit, so the container is guaranteed to
  // be in the DOM and the widget renders into the header (not a floating div).
  // The widget then manages login/logout + token storage on its own.
  useEffect(() => {
    if (scriptInjected.current) return;
    if (!document.getElementById("mirpass")) return; // wait for the container
    scriptInjected.current = true;
    const s = document.createElement("script");
    s.src = "https://pass.mirpri.com/mirpass-v1.min.js";
    s.setAttribute("data-app-id", APP_ID);
    s.setAttribute("data-theme", "auto");
    s.setAttribute("data-appearance", "both");
    document.head.appendChild(s);
  });

  const loadUser = useCallback(async (tok: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/me", {
        headers: { Authorization: `Bearer ${tok}` },
      });
      setUser(res.ok ? ((await res.json()) as UserProfile) : null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    const tok = readToken();
    setToken(tok);
    if (tok) await loadUser(tok);
    else setUser(null);
  }, [loadUser]);

  // The widget doesn't emit a "logged in" event, so poll localStorage to detect
  // login/logout (also covers the post-redirect load) and refetch our profile.
  useEffect(() => {
    let current = readToken();
    if (current) loadUser(current);
    else setLoading(false);

    const check = () => {
      const next = readToken();
      if (next !== current) {
        current = next;
        setToken(next);
        if (next) loadUser(next);
        else setUser(null);
      }
    };
    const interval = setInterval(check, 1000);
    window.addEventListener("focus", check);
    window.addEventListener("storage", check);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", check);
      window.removeEventListener("storage", check);
    };
  }, [loadUser]);

  const login = useCallback(() => {
    window.mirpassWidget?._login?.();
  }, []);

  return (
    <AuthContext.Provider
      value={{ appId: APP_ID, token, user, loading, refresh, login }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
