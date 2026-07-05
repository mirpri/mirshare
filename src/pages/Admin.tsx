import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../components/ui/Toast";
import { formatBytes, formatDate } from "../lib/format";
import { Button } from "../components/ui/Button";
import type { AdminUserRow } from "../../shared/types";

type SortKey = "username" | "file_count" | "storage_used" | "storage_limit" | "created_at";
type SortDir = "asc" | "desc";
type Filter = "all" | "admin" | "pro" | "over";

export default function Admin() {
  const { token, user, loading } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("username");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  async function load() {
    try {
      setRows(await api.adminUsers());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    if (user?.is_admin) load();
  }, [user?.is_admin]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let filtered = q ? rows.filter((r) => r.username.toLowerCase().includes(q)) : rows;
    if (filter === "admin") filtered = filtered.filter((r) => r.is_admin);
    if (filter === "pro") filtered = filtered.filter((r) => r.is_pro);
    if (filter === "over") filtered = filtered.filter((r) => r.storage_limit > 0 && r.storage_used / r.storage_limit > 0.9);
    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp = typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number);
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [rows, search, filter, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "username" ? "asc" : "desc");
    }
  }

  function sortIcon(key: SortKey) {
    if (sortKey !== key) return <ArrowUpDown size={12} className="opacity-40" />;
    return sortDir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />;
  }

  if (loading)
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-10 animate-pulse rounded-xs bg-hover" />
        ))}
      </div>
    );
  if (!token || !user?.is_admin)
    return <p className="text-center text-muted">Admins only.</p>;

  const totalFiles = rows.reduce((n, r) => n + r.file_count, 0);
  const totalUsed = rows.reduce((n, r) => n + r.storage_used, 0);

  return (
    <div>
      <h1 className="text-2xl font-bold">Admin · Users</h1>
      <p className="mt-1 text-sm text-muted">Set per-user storage quotas and admin rights.</p>

      <div className="mt-4 flex divide-x divide-border rounded-xs border border-border bg-card text-sm">
        <Stat label="Users" value={rows.length} />
        <Stat label="Files" value={totalFiles} />
        <Stat label="Storage used" value={formatBytes(totalUsed)} />
      </div>

      {error && <p className="mt-4 text-error">{error}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search username"
            className="mp-input h-8 w-44 rounded-xs border border-border bg-card pr-2 pl-8 text-sm font-mono text-body transition-[border-color,box-shadow] duration-200"
          />
        </div>
        <div className="flex gap-1">
          {(["all", "admin", "pro", "over"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-xs border px-2.5 py-1 text-xs font-medium transition-colors duration-150 active:scale-95 ${
                filter === f
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-border text-muted hover:bg-hover hover:text-body"
              }`}
            >
              {f === "all" ? "All" : f === "admin" ? "Admins" : f === "pro" ? "Pro" : "Over quota"}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xs border border-border">
        <table className="w-full min-w-160 border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-hover text-left text-xs font-semibold tracking-wide text-muted uppercase">
              <Th onClick={() => toggleSort("username")}>User {sortIcon("username")}</Th>
              <Th onClick={() => toggleSort("file_count")}>Files {sortIcon("file_count")}</Th>
              <Th onClick={() => toggleSort("storage_used")}>Used {sortIcon("storage_used")}</Th>
              <Th onClick={() => toggleSort("storage_limit")}>Quota (MB) {sortIcon("storage_limit")}</Th>
              <th className="px-4 py-2">Admin</th>
              <th className="px-4 py-2">Pro</th>
              <Th onClick={() => toggleSort("created_at")}>Joined {sortIcon("created_at")}</Th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <UserRow
                key={r.username}
                row={r}
                isSelf={r.username === user.username}
                onSaved={async () => {
                  await load();
                  toast(`Updated ${r.username}`, "success");
                }}
              />
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-muted">
                  No users match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex-1 px-5 py-3">
      <p className="text-xs tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}

function Th({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <th className="px-4 py-2">
      <button
        onClick={onClick}
        className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-muted uppercase transition-colors duration-150 hover:text-body"
      >
        {children}
      </button>
    </th>
  );
}

function UserRow({
  row,
  isSelf,
  onSaved,
}: {
  row: AdminUserRow;
  isSelf: boolean;
  onSaved: () => void;
}) {
  const [limitMb, setLimitMb] = useState(
    Math.round(row.storage_limit / (1024 * 1024))
  );
  const [isAdmin, setIsAdmin] = useState(row.is_admin);
  const [isPro, setIsPro] = useState(row.is_pro);
  const [busy, setBusy] = useState(false);

  const dirty =
    Math.round(row.storage_limit / (1024 * 1024)) !== limitMb ||
    row.is_admin !== isAdmin ||
    row.is_pro !== isPro;

  const pct = row.storage_limit > 0 ? Math.min(100, (row.storage_used / row.storage_limit) * 100) : 0;

  async function save() {
    setBusy(true);
    try {
      await api.adminUpdateUser(row.username, {
        storage_limit: Math.max(0, Math.round(limitMb * 1024 * 1024)),
        is_admin: isAdmin,
        is_pro: isPro,
      });
      onSaved();
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr className={`mp-row border-b border-border ${dirty ? "border-l-2 border-l-accent" : ""}`}>
      <td className="px-4 py-2 font-medium">
        {row.username}
        {isSelf && <span className="ml-1 text-xs text-muted">(you)</span>}
      </td>
      <td className="px-4 py-2">{row.file_count}</td>
      <td className="px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="whitespace-nowrap text-muted">{formatBytes(row.storage_used)}</span>
          <div className="h-1.5 w-14 overflow-hidden rounded-xs bg-hover">
            <div className={`h-full ${pct > 90 ? "bg-error" : "bg-accent"}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      </td>
      <td className="px-4 py-2">
        <input
          type="number"
          min={0}
          value={limitMb}
          onChange={(e) => setLimitMb(Number(e.target.value))}
          className="mp-input h-8 w-24 rounded-xs border border-border bg-card px-2 text-sm font-mono text-body transition-[border-color,box-shadow] duration-200"
        />
      </td>
      <td className="px-4 py-2">
        <input
          type="checkbox"
          checked={isAdmin}
          disabled={isSelf}
          title={isSelf ? "You cannot change your own admin status" : ""}
          onChange={(e) => setIsAdmin(e.target.checked)}
        />
      </td>
      <td className="px-4 py-2">
        <input
          type="checkbox"
          checked={isPro}
          onChange={(e) => setIsPro(e.target.checked)}
        />
      </td>
      <td className="px-4 py-2 text-muted">{formatDate(row.created_at)}</td>
      <td className="px-4 py-2">
        <Button size="sm" variant="primary" onClick={save} disabled={!dirty || busy}>
          Save
        </Button>
      </td>
    </tr>
  );
}
