import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  Download,
  Eye,
  FileEdit,
  Heart,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../components/ui/Toast";
import { formatBytes, formatDate } from "../lib/format";
import { fileIcon } from "../lib/fileIcon";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Input } from "../components/ui/Input";
import { Field } from "../components/ui/Field";
import { Modal } from "../components/ui/Modal";
import type {
  DownloaderRecord,
  FileMeta,
  LikerRecord,
} from "../../shared/types";

type SortKey =
  "filename" | "size" | "updated_at" | "views" | "downloads" | "likes";
type SortDir = "asc" | "desc";

export default function Manage() {
  const { token, user, refresh, login } = useAuth();
  const toast = useToast();
  const [files, setFiles] = useState<FileMeta[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("updated_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [dragOver, setDragOver] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<FileMeta | null>(null);
  const [deleting, setDeleting] = useState<FileMeta | null>(null);
  const [viewingDownloaders, setViewingDownloaders] = useState<FileMeta | null>(
    null,
  );
  const [viewingLikers, setViewingLikers] = useState<FileMeta | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setFiles(await api.listMyFiles());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) load();
  }, [token, load]);

  // Making the whole window a drop target means the pointer regularly nears
  // the top/bottom edge while dragging, which triggers the browser's native
  // drag-auto-scroll — growing the page behind the fixed overlay and shoving
  // its contents down. Lock body scroll for the duration, same as Modal does
  // while a dialog is open.
  useEffect(() => {
    if (!dragOver) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [dragOver]);

  // Dropping a file anywhere on the page uploads it — not just onto the file
  // list. Native window listeners (not the div's React handlers) so this
  // works no matter what's under the pointer, and so we can preventDefault
  // early enough that the browser never tries to navigate to the file.
  useEffect(() => {
    if (!token) return;
    const isFileDrag = (e: DragEvent) =>
      !!e.dataTransfer?.types.includes("Files");

    function onWindowDragOver(e: DragEvent) {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      setDragOver(true);
    }
    function onWindowDragLeave(e: DragEvent) {
      // Only clear on leaving the window itself — crossing between child
      // elements fires dragleave too, and would otherwise flicker.
      if (
        e.clientX <= 0 ||
        e.clientY <= 0 ||
        e.clientX >= window.innerWidth ||
        e.clientY >= window.innerHeight
      ) {
        setDragOver(false);
      }
    }
    function onWindowDrop(e: DragEvent) {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) pickFile(f);
    }

    window.addEventListener("dragover", onWindowDragOver);
    window.addEventListener("dragleave", onWindowDragLeave);
    window.addEventListener("drop", onWindowDrop);
    return () => {
      window.removeEventListener("dragover", onWindowDragOver);
      window.removeEventListener("dragleave", onWindowDragLeave);
      window.removeEventListener("drop", onWindowDrop);
    };
  }, [token]);

  const used = user?.storage_used ?? 0;
  const limit = user?.storage_limit ?? 0;
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const remaining = Math.max(0, limit - used);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? files.filter((f) => f.filename.toLowerCase().includes(q))
      : files;
    const sorted = [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp =
        typeof av === "string"
          ? av.localeCompare(bv as string)
          : (av as number) - (bv as number);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [files, search, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "filename" ? "asc" : "desc");
    }
  }

  function sortIcon(key: SortKey) {
    if (sortKey !== key)
      return <ArrowUpDown size={12} className="opacity-40" />;
    return sortDir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />;
  }

  async function afterChange() {
    await load();
    await refresh();
  }

  function pickFile(f: File) {
    setPendingFile(f);
  }

  if (!token)
    return (
      <Card className="mx-auto max-w-md text-center">
        <p className="text-body">Sign in with mirpass to manage your files.</p>
        <Button variant="primary" className="mt-4" onClick={login}>
          Sign in with mirpass
        </Button>
      </Card>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold mr-2">My Files</h1>
          {user?.is_pro && <Badge tone="warning">PRO</Badge>}
        </div>
        {user && limit > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted">
            <span>
              {formatBytes(used)} / {formatBytes(limit)}
            </span>
            <div className="h-1.5 w-20 overflow-hidden rounded-xs bg-hover">
              <div
                className={`h-full ${pct > 90 ? "bg-error" : "bg-accent"}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
        <span className="hidden flex-1 sm:block" />
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files"
              className="mp-input h-8 w-full rounded-xs border border-border bg-card pr-2 pl-8 text-sm font-mono text-body transition-[border-color,box-shadow] duration-200 sm:w-44"
            />
          </div>
          <Button
            variant="primary"
            icon={<UploadCloud size={14} />}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) pickFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      {error && <p className="text-sm text-error">{error}</p>}

      <Card padding="0">
          {loading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-10 animate-pulse rounded-xs bg-hover"
                />
              ))}
            </div>
          ) : visible.length === 0 && files.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <UploadCloud size={32} className="text-muted" />
              <p className="text-muted">No files yet.</p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Upload your first file
              </Button>
            </div>
          ) : visible.length === 0 ? (
            <p className="p-6 text-center text-muted">
              No files match "{search}".
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-160 border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-hover text-left text-xs font-semibold tracking-wide text-muted uppercase">
                    <Th onClick={() => toggleSort("filename")}>
                      Name {sortIcon("filename")}
                    </Th>
                    <Th onClick={() => toggleSort("size")}>
                      Size {sortIcon("size")}
                    </Th>
                    <Th onClick={() => toggleSort("updated_at")}>
                      Updated {sortIcon("updated_at")}
                    </Th>
                    <Th onClick={() => toggleSort("views")} title="Views">
                      <Eye size={12} /> {sortIcon("views")}
                    </Th>
                    <Th
                      onClick={() => toggleSort("downloads")}
                      title="Downloads"
                    >
                      <Download size={12} /> {sortIcon("downloads")}
                    </Th>
                    <Th onClick={() => toggleSort("likes")} title="Likes">
                      <Heart size={12} /> {sortIcon("likes")}
                    </Th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((f) => {
                    const Icon = fileIcon(f.filename);
                    const shareLink = `${window.location.origin}/f/${f.id}`;
                    return (
                      <tr
                        key={f.id}
                        className="mp-row border-b border-border last:border-0"
                      >
                        <td className="w-full max-w-0 min-w-40 px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <Icon size={15} className="shrink-0 text-muted" />
                            <a
                              href={shareLink}
                              className="min-w-0 truncate text-accent hover:underline"
                              title={f.filename}
                            >
                              {f.filename}
                            </a>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                          {formatBytes(f.size)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                          <div className="flex items-center gap-1">
                            {formatDate(f.updated_at)}
                            {f.created_at != f.updated_at && (
                              <span
                                title={`Created ${formatDate(f.created_at)}`}
                                className=""
                              >
                                <FileEdit size={13} />
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className="px-4 py-2.5 whitespace-nowrap text-muted"
                          title="Views"
                        >
                          <span className="inline-flex items-center gap-1">
                            <Eye size={13} /> {f.views}
                          </span>
                        </td>
                        <td
                          className="px-4 py-2.5 whitespace-nowrap text-muted"
                          title="Downloads"
                        >
                          <span className={`inline-flex items-center gap-1 ${f.track_downloads ? "hover:text-accent hover:border-accent cursor-pointer border-dashed border-b border-muted" : "text-muted"}`}
                            onClick={()=>{f.track_downloads&&setViewingDownloaders(f)}}
                          >
                            <Download size={13} /> {f.downloads}
                          </span>
                        </td>
                        <td
                          className="px-4 py-2.5 whitespace-nowrap text-muted"
                          title="Likes"
                        >
                          <span className={`inline-flex items-center gap-1 ${f.likes>0?"hover:text-accent hover:border-accent cursor-pointer border-dashed border-b border-muted":"text-muted"}`} onClick={()=>{f.likes>0&&setViewingLikers(f)}}>
                            <Heart size={13} /> {f.likes}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <RowActions
                            file={f}
                            onCopy={() => {
                              navigator.clipboard.writeText(shareLink);
                              toast("Link copied", "success");
                            }}
                            onDownloaders={() => setViewingDownloaders(f)}
                            onLikers={() => setViewingLikers(f)}
                            onEdit={() => setEditing(f)}
                            onDelete={() => setDeleting(f)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </Card>

      {pendingFile && (
        <UploadDialog
          file={pendingFile}
          remaining={remaining}
          isPro={!!user?.is_pro}
          onClose={() => setPendingFile(null)}
          onUploaded={async () => {
            setPendingFile(null);
            await afterChange();
            toast("File uploaded", "success");
          }}
        />
      )}

      {editing && (
        <EditDialog
          file={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await afterChange();
            toast("Changes saved", "success");
          }}
        />
      )}

      {deleting && (
        <Modal
          title="Delete file"
          okText="Delete"
          danger
          onCancel={() => setDeleting(null)}
          onOk={async () => {
            await api.deleteFile(deleting.id);
            setDeleting(null);
            await afterChange();
            toast("File deleted", "success");
          }}
        >
          <p className="text-sm text-body">
            Delete <strong>{deleting.filename}</strong>? This cannot be undone.
          </p>
        </Modal>
      )}

      {viewingDownloaders && (
        <DownloadersDialog
          file={viewingDownloaders}
          onClose={() => setViewingDownloaders(null)}
        />
      )}

      {viewingLikers && (
        <LikersDialog
          file={viewingLikers}
          onClose={() => setViewingLikers(null)}
        />
      )}

      {dragOver && (
        <div
          className="fixed inset-0 z-[2000] flex flex-col items-center justify-center gap-3 backdrop-blur-sm"
          style={{ background: "color-mix(in srgb, var(--surface-page) 70%, transparent)" }}
        >
          <UploadCloud size={56} className="text-accent" />
          <p className="text-lg font-semibold text-body">Drop to upload</p>
          <p className="text-sm text-muted">Release the file anywhere on this page</p>
        </div>
      )}
    </div>
  );
}

function Th({
  children,
  onClick,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  title?: string;
}) {
  return (
    <th className="px-4 py-2">
      <button
        onClick={onClick}
        title={title}
        className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-muted uppercase transition-colors duration-150 hover:text-body"
      >
        {children}
      </button>
    </th>
  );
}

function RowActions({
  onCopy,
  onEdit,
  onDelete,
}: {
  file: FileMeta;
  onCopy: () => void;
  onDownloaders: () => void;
  onLikers: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const btn =
    "rounded-xs p-1.5 text-muted transition-colors duration-150 hover:bg-hover active:scale-95";
  return (
    <div className="inline-flex items-center gap-1">
      <button
        title="Copy link"
        onClick={onCopy}
        className={`${btn} hover:text-accent`}
      >
        <Copy size={14} />
      </button>
      <button
        title="Edit"
        onClick={onEdit}
        className={`${btn} hover:text-accent`}
      >
        <Pencil size={14} />
      </button>
      <button
        title="Delete"
        onClick={onDelete}
        className={`${btn} hover:text-error`}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

function UploadDialog({
  file,
  remaining,
  isPro,
  onClose,
  onUploaded,
}: {
  file: File;
  remaining: number;
  isPro: boolean;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const [track, setTrack] = useState(false);
  const [directLink, setDirectLink] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tooBig = remaining > 0 && file.size > remaining;

  async function handleUpload() {
    setError(null);
    if (tooBig) {
      setError(
        `File is ${formatBytes(file.size)} but only ${formatBytes(remaining)} of quota remains.`,
      );
      return;
    }
    setProgress(0);
    try {
      await api.upload(file, { track, direct_link: directLink }, setProgress);
      onUploaded();
    } catch (e) {
      setError((e as Error).message);
      setProgress(null);
    }
  }

  return (
    <Modal
      title="Upload file"
      okText={progress !== null ? `Uploading… ${progress}%` : "Upload"}
      onCancel={onClose}
      onOk={handleUpload}
      confirmLoading={progress !== null}
    >
      <div className="space-y-4">
        <p className="truncate text-sm text-body" title={file.name}>
          {file.name}{" "}
          <span className="text-muted">· {formatBytes(file.size)}</span>
        </p>
        {isPro && (
          <div className="flex flex-col gap-2 text-sm text-muted">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={track}
                onChange={(e) => setTrack(e.target.checked)}
              />
              Record downloaders (Requires login)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={directLink}
                onChange={(e) => setDirectLink(e.target.checked)}
              />
              Direct download link
            </label>
          </div>
        )}
        {error && <p className="text-sm text-error">{error}</p>}
      </div>
    </Modal>
  );
}

function EditDialog({
  file,
  onClose,
  onSaved,
}: {
  file: FileMeta;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const [filename, setFilename] = useState(file.filename);
  const [track, setTrack] = useState(file.track_downloads);
  const [directLink, setDirectLink] = useState(file.direct_link);
  const [busy, setBusy] = useState(false);
  const [replaceProgress, setReplaceProgress] = useState<number | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  async function save() {
    setBusy(true);
    try {
      await api.updateFile(file.id, {
        filename,
        track,
        direct_link: directLink,
      });
      onSaved();
    } finally {
      setBusy(false);
    }
  }

  async function handleReplace(f: File) {
    setReplaceProgress(0);
    try {
      await api.replaceFile(file.id, f, setReplaceProgress);
      onSaved();
    } finally {
      setReplaceProgress(null);
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    }
  }

  return (
    <Modal
      title="Edit file"
      okText="Save"
      confirmLoading={busy}
      onCancel={onClose}
      onOk={save}
    >
      <div className="space-y-4">
        <Field label="Filename">
          <Input
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
          />
        </Field>
        {user?.is_pro && (
          <div className="flex flex-col gap-2 text-sm text-muted">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={track}
                onChange={(e) => setTrack(e.target.checked)}
              />
              Record downloaders (Requires login)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={directLink}
                onChange={(e) => setDirectLink(e.target.checked)}
              />
              Direct download link
            </label>
          </div>
        )}
        <div className="flex items-center gap-3 border-t border-border pt-3">
          <Button
            size="sm"
            icon={<RefreshCw size={14} />}
            disabled={replaceProgress !== null}
            onClick={() => replaceInputRef.current?.click()}
          >
            Replace file
          </Button>
          {replaceProgress !== null && (
            <span className="text-xs text-muted">{replaceProgress}%</span>
          )}
          <input
            ref={replaceInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleReplace(f);
            }}
          />
        </div>
      </div>
    </Modal>
  );
}

function DownloadersDialog({
  file,
  onClose,
}: {
  file: FileMeta;
  onClose: () => void;
}) {
  const [downloaders, setDownloaders] = useState<DownloaderRecord[] | null>(
    null,
  );

  useEffect(() => {
    api
      .downloaders(file.id)
      .then(setDownloaders)
      .catch(() => setDownloaders([]));
  }, [file.id]);

  return (
    <Modal
      title={`Downloaders · ${file.filename}`}
      footer={<Button onClick={onClose}>Close</Button>}
      onCancel={onClose}
    >
      {downloaders === null ? (
        <p className="text-muted">Loading…</p>
      ) : downloaders.length === 0 ? (
        <p className="text-muted">No downloads recorded yet.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {downloaders.map((d, i) => (
            <li key={i} className="flex justify-between">
              <span>{d.username ?? "Anonymous"}</span>
              <span className="text-muted">{formatDate(d.downloaded_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function LikersDialog({
  file,
  onClose,
}: {
  file: FileMeta;
  onClose: () => void;
}) {
  const [likers, setLikers] = useState<LikerRecord[] | null>(null);

  useEffect(() => {
    api
      .likers(file.id)
      .then(setLikers)
      .catch(() => setLikers([]));
  }, [file.id]);

  return (
    <Modal
      title={`Likers · ${file.filename}`}
      footer={<Button onClick={onClose}>Close</Button>}
      onCancel={onClose}
    >
      {likers === null ? (
        <p className="text-muted">Loading…</p>
      ) : likers.length === 0 ? (
        <p className="text-muted">No likes yet.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {likers.map((l, i) => (
            <li key={i} className="flex justify-between">
              <span>{l.username}</span>
              <span className="text-muted">{formatDate(l.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
