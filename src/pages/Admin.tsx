import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../components/ui/Toast";
import { formatBytes, formatDate } from "../lib/format";
import { fileIcon } from "../lib/fileIcon";
import { Button } from "../components/ui/Button";
import { Modal } from "../components/ui/Modal";
import type { AdminUserRow, FileMeta } from "../../shared/types";

type SortKey = "username" | "file_count" | "storage_used" | "storage_limit" | "created_at";
type SortDir = "asc" | "desc";
type Filter = "all" | "admin" | "pro" | "over";
type FileSortKey = "filename" | "owner" | "size" | "created_at";

export default function Admin() {
  const { token, user, loading } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("username");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [deletingUser, setDeletingUser] = useState<AdminUserRow | null>(null);
  const [deletingUserBusy, setDeletingUserBusy] = useState(false);

  const [files, setFiles] = useState<FileMeta[]>([]);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [fileSearch, setFileSearch] = useState("");
  const [fileSortKey, setFileSortKey] = useState<FileSortKey>("created_at");
  const [fileSortDir, setFileSortDir] = useState<SortDir>("desc");
  const [deletingFile, setDeletingFile] = useState<FileMeta | null>(null);
  const [deletingFileBusy, setDeletingFileBusy] = useState(false);

  async function load() {
    try {
      setRows(await api.adminUsers());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function loadFiles() {
    try {
      setFiles(await api.adminFiles());
      setFilesError(null);
    } catch (e) {
      setFilesError((e as Error).message);
    }
  }

  useEffect(() => {
    if (user?.is_admin) {
      load();
      loadFiles();
    }
  }, [user?.is_admin]);

  async function deleteUser() {
    if (!deletingUser) return;
    setDeletingUserBusy(true);
    try {
      await api.adminDeleteUser(deletingUser.username);
      setDeletingUser(null);
      await Promise.all([load(), loadFiles()]);
      toast(`Deleted ${deletingUser.username}`, "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setDeletingUserBusy(false);
    }
  }

  async function deleteFile() {
    if (!deletingFile) return;
    setDeletingFileBusy(true);
    try {
      await api.adminDeleteFile(deletingFile.id);
      setDeletingFile(null);
      await Promise.all([loadFiles(), load()]);
      toast(`Deleted ${deletingFile.filename}`, "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setDeletingFileBusy(false);
    }
  }

  const visibleFiles = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    const filtered = q
      ? files.filter(
          (f) =>
            f.filename.toLowerCase().includes(q) ||
            f.owner.toLowerCase().includes(q)
        )
      : files;
    return [...filtered].sort((a, b) => {
      const av = a[fileSortKey];
      const bv = b[fileSortKey];
      const cmp =
        typeof av === "string"
          ? av.localeCompare(bv as string)
          : (av as number) - (bv as number);
      return fileSortDir === "asc" ? cmp : -cmp;
    });
  }, [files, fileSearch, fileSortKey, fileSortDir]);

  function toggleFileSort(key: FileSortKey) {
    if (fileSortKey === key) {
      setFileSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setFileSortKey(key);
      setFileSortDir(key === "filename" || key === "owner" ? "asc" : "desc");
    }
  }

  function fileSortIcon(key: FileSortKey) {
    if (fileSortKey !== key)
      return <ArrowUpDown size={12} className="opacity-40" />;
    return fileSortDir === "asc" ? (
      <ArrowUp size={12} />
    ) : (
      <ArrowDown size={12} />
    );
  }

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
      <h1 className="text-2xl font-bold">Admin Panel</h1>

      <div className="mt-4 flex divide-x divide-border rounded-xs border border-border bg-card text-sm">
        <Stat label="Users" value={rows.length} />
        <Stat label="Files" value={totalFiles} />
        <Stat label="Storage" value={formatBytes(totalUsed)} />
      </div>

      <h2 className="mt-10 text-xl font-bold">Users</h2>
      <p className="mt-1 text-sm text-muted">Set per-user storage quotas and admin rights.</p>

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
                onDelete={() => setDeletingUser(r)}
              />
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-muted">
                  No users match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 text-xl font-bold">Files</h2>
      <p className="mt-1 text-sm text-muted">
        Browse and delete any file uploaded by any user.
      </p>

      {filesError && <p className="mt-4 text-error">{filesError}</p>}

      <div className="mt-6">
        <div className="relative w-44">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <input
            value={fileSearch}
            onChange={(e) => setFileSearch(e.target.value)}
            placeholder="Search filename/owner"
            className="mp-input h-8 w-44 rounded-xs border border-border bg-card pr-2 pl-8 text-sm font-mono text-body transition-[border-color,box-shadow] duration-200"
          />
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xs border border-border">
        <table className="w-full min-w-160 border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-hover text-left text-xs font-semibold tracking-wide text-muted uppercase">
              <Th onClick={() => toggleFileSort("filename")}>Name {fileSortIcon("filename")}</Th>
              <Th onClick={() => toggleFileSort("owner")}>Owner {fileSortIcon("owner")}</Th>
              <Th onClick={() => toggleFileSort("size")}>Size {fileSortIcon("size")}</Th>
              <Th onClick={() => toggleFileSort("created_at")}>Created {fileSortIcon("created_at")}</Th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {visibleFiles.map((f) => {
              const Icon = fileIcon(f.filename);
              return (
                <tr key={f.id} className="mp-row border-b border-border last:border-0">
                  <td className="w-full max-w-0 px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <Icon size={15} className="shrink-0 text-muted" />
                      <span className="min-w-0 truncate" title={f.filename}>
                        {f.filename}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-muted">{f.owner}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-muted">{formatBytes(f.size)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-muted">{formatDate(f.created_at)}</td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <button
                      title="Delete"
                      onClick={() => setDeletingFile(f)}
                      className="rounded-xs p-1.5 text-muted transition-colors duration-150 hover:bg-hover hover:text-error active:scale-95"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
            {visibleFiles.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted">
                  No files match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {deletingUser && (
        <Modal
          title="Delete user"
          okText="Delete"
          danger
          confirmLoading={deletingUserBusy}
          onCancel={() => setDeletingUser(null)}
          onOk={deleteUser}
        >
          <p className="text-sm text-body">
            Delete <strong>{deletingUser.username}</strong>? This removes the
            account and cascades to all {deletingUser.file_count} of their
            files, likes, and download records. This cannot be undone.
          </p>
        </Modal>
      )}

      {deletingFile && (
        <Modal
          title="Delete file"
          okText="Delete"
          danger
          confirmLoading={deletingFileBusy}
          onCancel={() => setDeletingFile(null)}
          onOk={deleteFile}
        >
          <p className="text-sm text-body">
            Delete <strong>{deletingFile.filename}</strong> (owned by{" "}
            {deletingFile.owner})? This cannot be undone.
          </p>
        </Modal>
      )}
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
  onDelete,
}: {
  row: AdminUserRow;
  isSelf: boolean;
  onSaved: () => void;
  onDelete: () => void;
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
      <td className="px-4 py-2">
        <button
          title={isSelf ? "You cannot delete your own account" : "Delete user"}
          disabled={isSelf}
          onClick={onDelete}
          className="rounded-xs p-1.5 text-muted transition-colors duration-150 hover:bg-hover hover:text-error active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
        >
          <Trash2 size={14} />
        </button>
      </td>
    </tr>
  );
}
