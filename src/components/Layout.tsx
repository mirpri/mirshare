import { Link, NavLink, useLocation } from "react-router-dom";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../lib/auth";

function navClass({ isActive }: { isActive: boolean }) {
  return `border-b-2 px-1 py-0.5 text-sm font-medium transition-colors ${
    isActive
      ? "border-accent text-body"
      : "border-transparent text-muted hover:border-border hover:text-body"
  }`;
}

export default function Layout({ children }: { children: ReactNode }) {
  const { token, user } = useAuth();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-page text-body">
      <header
        className={`sticky top-0 z-10 border-b transition-colors ${
          scrolled ? "border-border bg-card" : "border-border/50 bg-transparent"
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2">
          <Link to="/" className="mr-2 flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-body">
              mirshare
            </span>
          </Link>
          <nav className="flex items-center gap-2">
            {token && (
              <NavLink to="/manage" className={navClass}>
                Files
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
      <main key={location.pathname} className="page-transition mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-8">
        {children}
      </main>
      <footer className="mx-auto max-w-5xl px-4 py-3 text-center text-xs text-muted">
        <a href="https://github.com/mirpri/mirshare">Mirshare</a>
        &nbsp;· &copy; 2026&nbsp;
        <a href="https://github.com/mirpri">Mirpri</a>
      </footer>
    </div>
  );
}
