import { Link, NavLink } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "../lib/auth";

function navClass({ isActive }: { isActive: boolean }) {
  return `border-b-2 px-3 py-1.5 text-sm font-medium transition-colors ${
    isActive
      ? "border-accent text-body"
      : "border-transparent text-muted hover:border-border hover:text-body"
  }`;
}

export default function Layout({ children }: { children: ReactNode }) {
  const { token, user } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-page text-body">
      <header
        className="sticky top-0 z-10 border-b border-border bg-card"
        style={{ boxShadow: "var(--shadow-sm)" }}
      >
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3">
          <Link to="/" className="mr-2 flex items-center gap-2">
            <span className="text-xl font-bold tracking-tight text-body">
              mirshare
            </span>
          </Link>
          <nav className="flex items-center gap-1">
            {token && (
              <NavLink to="/manage" className={navClass}>
                My Files
              </NavLink>
            )}
            {user?.is_admin && (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            )}
          </nav>
          <div className="ml-auto flex items-center">
            {/* mirpass widget renders its Sign In button / profile menu here */}
            <div id="mirpass" className="h-8" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      <footer className="mx-auto max-w-5xl px-4 py-8 text-center text-xs text-muted">
        mirshare · &copy; 2026 Mirpri
      </footer>
    </div>
  );
}
